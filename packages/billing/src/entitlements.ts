import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { CREDIT_COST_MICRO_USD } from "./plans";
import { UsageLimitError } from "./errors";

/** Subscription statuses that grant access — `past_due` gets a grace period rather than an immediate cutoff. */
export const PAID_STATUSES: readonly string[] = ["active", "trialing", "past_due"];

/**
 * Prisma `Profile` where-clause matching anyone with a real Subscription
 * row. Shared so every batch job (the report/reminder/prompt/usage-alert
 * crons) uses the exact same definition as `getEntitlements`, instead of
 * each re-deriving it from `Subscription` alone.
 *
 * There's no free/paid split anymore — every signed-up user has a real
 * Stripe-backed `Subscription` (free-tier signups are enrolled on a $0
 * tier), so this now matches effectively all users. `status`/`periodStart`/
 * `periodEnd` stay informational; the only thing that actually gates an LLM
 * call is `creditsBalance` (see `canUseLlm`/`assertLlmAllowed` below).
 *
 * `FreePaidTier` (the old admin comp mechanism) no longer exists — comps are
 * a real Stripe subscription with a 100%-off coupon, flowing through this
 * same `subscription` branch with no special case (see
 * docs/plans/credits-billing-migration.md).
 */
export function paidProfileWhere(): Prisma.ProfileWhereInput {
  return {
    subscription: { isNot: null },
  };
}

export type Entitlements = {
  status: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  /** `BillingAccount.creditsBalance` — the unit of account for AI usage.
   * See `CREDIT_COST_MICRO_USD` for what one credit costs us at provider
   * rates. */
  creditsBalance: number;
  canUseLlm: boolean;
  /**
   * Why `canUseLlm` is false. `"no_credits"` when the balance has hit zero;
   * `"none"` whenever usage is still allowed.
   */
  limitReason: "none" | "no_credits";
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
 *
 * There's no free/paid feature split: every user can use every feature.
 * `canUseLlm` is the **only** gate left, and it's purely a credits check —
 * see `debitCredits`/`creditsForCostMicroUsd` below for how the balance is
 * spent.
 */
export async function getEntitlements(userId: string): Promise<Entitlements> {
  const profileId = await resolveProfileId(userId);
  const [user, subscription, billingAccount] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.subscription.findUnique({ where: { profileId } }),
    prisma.billingAccount.findUnique({ where: { profileId } }),
  ]);

  // Informational only — does not affect `canUseLlm`. This reads the same
  // `role` field that gates the content-management `/admin` CMS area, kept
  // as a separate predicate on purpose so "can manage content" and "gets AI
  // features for free" can't drift into meaning the same thing by accident.
  const isAdmin = user?.role === "admin";
  const status = subscription?.status ?? null;
  const periodStart = subscription?.currentPeriodStart ?? null;
  const periodEnd = subscription?.currentPeriodEnd ?? null;
  const creditsBalance = billingAccount?.creditsBalance ?? 0;

  const canUseLlm = creditsBalance > 0;
  const limitReason: Entitlements["limitReason"] = canUseLlm ? "none" : "no_credits";

  return {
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
 * Same as `getEntitlements`, but throws `UsageLimitError` when the user is
 * out of credits. Every user can reach this far — access isn't gated, only
 * further LLM spend is.
 */
export async function assertLlmAllowed(userId: string): Promise<Entitlements> {
  const entitlements = await getEntitlements(userId);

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
 * Debit `credits` from a profile's `BillingAccount.creditsBalance`, clamped
 * to never go below zero — an atomic floor, not a transaction/lock:
 *
 * ```sql
 * UPDATE billing_account
 * SET creditsBalance = GREATEST(creditsBalance - :cost, 0)
 * WHERE profileId = :id
 * ```
 *
 * The call already happened by the time this runs (this is the post-call
 * exact debit in `packages/ai/src/run-llm.ts`, wired in right after
 * `recordUsage()`), so the provider was already paid whether or not the
 * balance can cover it. The previous shape matched on `creditsBalance >=
 * credits` and threw when it couldn't — which `updateMany` turns into
 * *zero rows written*: the balance is left untouched and the caller's
 * log-and-swallow catch (same posture kept here — a debit failure must never
 * surface as a user-facing error) meant the user kept every credit while the
 * call still ran. Clamping to `GREATEST(..., 0)` instead means a short
 * balance always reaches zero rather than silently staying wherever it was.
 *
 * `$queryRaw` (not `updateMany`) for two reasons: `GREATEST` on the write has
 * no Prisma query-builder equivalent (`decrement` only ever subtracts, it
 * can't floor the result), and computing the shortfall requires the
 * *pre*-debit balance, which `RETURNING` alone can't give — by the time a
 * plain `UPDATE ... RETURNING` clause evaluates, the row already reflects
 * the new value. The `before` CTE's `SELECT ... FOR UPDATE` takes the row
 * lock up front, inside the same statement, so a concurrent debit on the
 * same profile blocks until this one finishes and then reads the balance it
 * left behind — an atomic read-then-write with no window for two debits to
 * race past each other and drive the balance negative, same guarantee
 * `updateMany`'s conditional `WHERE` gave before, just expressed as a floor
 * instead of a gate.
 *
 * The shortfall (how far the call's real cost exceeded what the balance
 * could pay) is logged rather than discarded — Phase 1's other two fixes
 * (unaborted streams, usage recorded on throw) close the other two ways a
 * call could go unbilled, so a logged overrun here is now the *only*
 * remaining trace of a call that outran its balance; worth being loud about
 * until Phase 5's reserve/settle gate makes it structurally impossible.
 *
 * Phase 2 adds the other half of that trace: a `CreditTransaction` row,
 * written via `tx.creditTransaction.create` inside the same `$transaction`
 * as the raw balance update, so the two either both land or neither does.
 * Before this, `prisma.creditTransaction.create` was only ever called for
 * grants (`sync.ts`'s `setCreditsBalance`) — the ledger recorded credits in
 * and never out, so a balance could never be reconstructed by summing it,
 * only trusted at face value. `amount` is the *actual* credits removed
 * (`row.balanceBefore - row.balanceAfter`), not the amount requested — on a
 * clamped/short debit those differ, and the gap is the same shortfall
 * already logged above, folded into `note` so it survives independently of
 * logs, which don't have the ledger's retention.
 *
 * No backfill: no historical debit data exists to backfill from (P5 in the
 * plan), so a profile's ledger only reconstructs its balance from this
 * commit forward — the first row's `note` is the only marker of that epoch,
 * there being no dedicated epoch table to stamp instead.
 */
export async function debitCredits(profileId: string, credits: number): Promise<void> {
  if (credits <= 0) return;

  await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ balanceBefore: number; balanceAfter: number }[]>`
      WITH before AS (
        SELECT "creditsBalance" AS "balanceBefore"
        FROM "billing_account"
        WHERE "profileId" = ${profileId}
        FOR UPDATE
      )
      UPDATE "billing_account" AS b
      SET "creditsBalance" = GREATEST(before."balanceBefore" - ${credits}, 0)
      FROM before
      WHERE b."profileId" = ${profileId}
      RETURNING before."balanceBefore", b."creditsBalance" AS "balanceAfter"
    `;

    if (!row) {
      // No `BillingAccount` row for this profile at all — distinct from an
      // insufficient balance, and not something clamping can fix.
      throw new UsageLimitError();
    }

    const shortfall = credits - row.balanceBefore;
    if (shortfall > 0) {
      console.error(
        `[billing] debit of ${credits} credits exceeded profile ${profileId}'s balance of ${row.balanceBefore} by ${shortfall} — clamped to 0, call already ran`,
      );
    }

    // `actualDebit` (not `credits`) is what the ledger must record: on a
    // clamped debit it's smaller than what was requested, and a row that
    // claimed the requested amount would make `balanceAfter` unreconcilable
    // against `SUM(amount)` — exactly the audit gap this transaction exists
    // to close.
    const actualDebit = row.balanceBefore - row.balanceAfter;
    await tx.creditTransaction.create({
      data: {
        profileId,
        type: "debit",
        amount: -actualDebit,
        balanceAfter: row.balanceAfter,
        note:
          shortfall > 0
            ? `requested ${credits}, balance only covered ${actualDebit} (short ${shortfall})`
            : null,
      },
    });
  });
}
