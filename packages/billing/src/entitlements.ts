import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { CREDIT_COST_MICRO_USD } from "./plans";
import { NotSubscribedError, UsageLimitError } from "./errors";
import { isFreeFeature, type Feature } from "./features";

/** Subscription statuses that grant access — `past_due` gets a grace period rather than an immediate cutoff. */
export const PAID_STATUSES: readonly string[] = ["active", "trialing", "past_due"];

/**
 * Prisma `Profile` where-clause matching anyone who counts as "paid": a
 * real subscription in a paid status. Shared so every batch job (the
 * report/reminder/prompt crons) uses the exact same definition of "paid" as
 * `getEntitlements`, instead of each re-deriving it from `Subscription` alone.
 *
 * Note this only reflects subscription *status* — not `creditsBalance`. A
 * canceled-but-not-yet-renewed edge case aside, batch jobs that page/email
 * users don't need the credits check `canUseLlm` applies; callers that
 * specifically gate an LLM call must use `getEntitlements`/`assertLlmAllowed`
 * instead, which also require `creditsBalance > 0` (see below).
 *
 * `FreePaidTier` (the old admin comp mechanism) no longer exists — comps are
 * a real Stripe subscription with a 100%-off coupon, flowing through this
 * same `subscription` branch with no special case (see
 * docs/plans/credits-billing-migration.md).
 */
export function paidProfileWhere(): Prisma.ProfileWhereInput {
  return {
    subscription: { status: { in: [...PAID_STATUSES] } },
  };
}

export type Entitlements = {
  paid: boolean;
  status: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  /** `BillingAccount.creditsBalance` — the unit of account for AI usage.
   * See `CREDIT_COST_MICRO_USD` for what one credit costs us at provider
   * rates. */
  creditsBalance: number;
  canUseLlm: boolean;
  /**
   * Why `canUseLlm` is false. `"not_paid"` when there's no subscription in a
   * paid status; `"no_credits"` when the subscription is paid but the
   * balance has hit zero. `"none"` whenever usage is still allowed.
   */
  limitReason: "none" | "not_paid" | "no_credits";
  isAdmin: boolean;
};

/**
 * Read-only view of a user's billing state. Pure DB reads (User role +
 * Subscription + BillingAccount) — never calls the Stripe API, so this is
 * safe to call on every LLM-gated request.
 *
 * Reads `BillingAccount.creditsBalance` directly — no `LlmUsage` aggregation
 * on this path. `LlmUsage` rows are still written for cost-tracking/admin
 * visibility (see `getUsageCostSummary`/`getUsageCostByProfile` in
 * `@repo/db`'s `queries/usage.ts`, and `/admin/billing`); they just no longer
 * feed this gate.
 */
export async function getEntitlements(userId: string): Promise<Entitlements> {
  const profileId = await resolveProfileId(userId);
  const [user, subscription, billingAccount] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.subscription.findUnique({ where: { profileId } }),
    prisma.billingAccount.findUnique({ where: { profileId } }),
  ]);

  // Informational only — does not affect `paid`/`canUseLlm`. This reads the
  // same `role` field that gates the content-management `/admin` CMS area,
  // kept as a separate predicate on purpose so "can manage content" and
  // "gets paid AI features for free" can't drift into meaning the same thing
  // by accident.
  const isAdmin = user?.role === "admin";
  const status = subscription?.status ?? null;
  const paid = status !== null && PAID_STATUSES.includes(status);
  const periodStart = subscription?.currentPeriodStart ?? null;
  const periodEnd = subscription?.currentPeriodEnd ?? null;
  const creditsBalance = billingAccount?.creditsBalance ?? 0;

  // The gate requires BOTH a paid subscription status AND a positive credits
  // balance. Balance alone is not sufficient: `customer.subscription.deleted`
  // deliberately leaves `creditsBalance` untouched on cancellation (see
  // "Webhook handler design" in docs/plans/credits-billing-migration.md), so
  // a canceled subscriber can still be sitting on leftover credits and must
  // not get access from that balance alone.
  const canUseLlm = paid && creditsBalance > 0;
  const limitReason: Entitlements["limitReason"] = canUseLlm
    ? "none"
    : !paid
      ? "not_paid"
      : "no_credits";

  return {
    paid,
    status,
    periodStart,
    periodEnd,
    creditsBalance,
    canUseLlm,
    limitReason,
    isAdmin,
  };
}

/**
 * Whether a user has tier access to `feature`. Short-circuits with no DB
 * read for free features; otherwise loads entitlements once. This is the
 * DB-backed companion to the pure registry in `features.ts` — use it for
 * per-request gating (MCP tools, dashboard routes).
 */
export async function canAccessFeature(
  userId: string,
  feature: Feature,
): Promise<boolean> {
  if (isFreeFeature(feature)) return true;
  const entitlements = await getEntitlements(userId);
  return entitlements.paid;
}

/**
 * Same as `getEntitlements`, but throws when the user isn't allowed to make
 * an LLM call — `NotSubscribedError` if they have no paid subscription,
 * `UsageLimitError` if they're subscribed but out of credits.
 */
export async function assertLlmAllowed(userId: string): Promise<Entitlements> {
  const entitlements = await getEntitlements(userId);

  if (!entitlements.paid) {
    throw new NotSubscribedError();
  }
  if (!entitlements.canUseLlm) {
    throw new UsageLimitError(undefined, entitlements.periodEnd);
  }

  return entitlements;
}

/**
 * Convert a provider-cost figure (as written to `LlmUsage.costMicroUsd`)
 * into the number of credits to debit, rounding up — a call that costs any
 * fraction of a credit still consumes a whole one, so cost is never
 * silently undercharged.
 */
export function creditsForCostMicroUsd(costMicroUsd: number): number {
  return Math.ceil(costMicroUsd / CREDIT_COST_MICRO_USD);
}

/**
 * Debit `credits` from a profile's `BillingAccount.creditsBalance` — an
 * atomic conditional decrement, not a transaction/lock:
 *
 * ```sql
 * UPDATE billing_account
 * SET creditsBalance = creditsBalance - :cost
 * WHERE profileId = :id AND creditsBalance >= :cost
 * ```
 *
 * Implemented via Prisma's `updateMany` with a `creditsBalance: { gte }`
 * where-clause rather than `$executeRaw`: Postgres still evaluates the
 * `WHERE` and the write as a single atomic statement, so two concurrent
 * debits racing on the same row can't both succeed and drive the balance
 * negative — same guarantee as the raw SQL, without hand-writing SQL or a
 * `$transaction`/row lock. `updateMany`'s reported `count` doubles as the
 * "rows affected" check the plan calls for: `0` means the `WHERE` matched no
 * row (balance too low for this debit), so nothing was written and this
 * throws the existing `UsageLimitError` — same mechanism the zero-balance
 * hard block already uses, not a new error type.
 *
 * Not yet wired into any call site (that's a later phase — see
 * `packages/ai/src/run-llm.ts`, which still gates purely on
 * `assertLlmAllowed` without debiting).
 */
export async function debitCredits(profileId: string, credits: number): Promise<void> {
  if (credits <= 0) return;

  const result = await prisma.billingAccount.updateMany({
    where: { profileId, creditsBalance: { gte: credits } },
    data: { creditsBalance: { decrement: credits } },
  });

  if (result.count === 0) {
    throw new UsageLimitError();
  }
}
