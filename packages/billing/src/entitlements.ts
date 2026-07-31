import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { INCLUDED_USAGE_MICRO_USD } from "./plans";
import { NotSubscribedError, UsageLimitError } from "./errors";
import { isFreeFeature, type Feature } from "./features";

/** Subscription statuses that grant access — `past_due` gets a grace period rather than an immediate cutoff. */
export const PAID_STATUSES: readonly string[] = ["active", "trialing", "past_due"];

/**
 * Prisma `Profile` where-clause matching anyone who counts as "paid": a
 * real subscription in a paid status. Deliberately excludes
 * `role === "admin"` — shared so every batch job (the report/reminder/prompt
 * crons) uses the exact same definition of "paid" as `getEntitlements`,
 * instead of each re-deriving it from `Subscription` alone.
 *
 * TODO(entitlements-rewrite, docs/plans/credits-billing-migration.md): this
 * used to also match an explicit `FreePaidTier` grant. That model was removed
 * in the credits-billing migration — comps are now meant to flow through a
 * real Stripe subscription with a 100%-off coupon, the same machinery as any
 * other subscriber — but the credits-aware gating rule ("paid status AND
 * creditsBalance > 0") hasn't landed yet. Minimal compile-fix only; not a
 * decision that comps are gone.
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
  /**
   * The allowance, in micro-USD of AI usage at provider cost (see
   * `INCLUDED_USAGE_MICRO_USD`). This is what the plan sells and what
   * `canUseLlm` is decided on — tokens are reported alongside it for
   * transparency, but they are not the unit of account.
   */
  includedUsageMicroUsd: number;
  usedUsageMicroUsd: number;
  remainingUsageMicroUsd: number;
  /** Tokens spent in the period. Informational only: comparable within one
   * model, not across them, which is why it doesn't gate anything. */
  usedTokens: number;
  canUseLlm: boolean;
  /**
   * Why `canUseLlm` is false — currently always the included allowance (there
   * is no billed overage to opt into; see plans.ts). `"none"` whenever usage
   * is still allowed.
   */
  limitReason: "none" | "included";
  isAdmin: boolean;
  /** True when `paid` comes from a `FreePaidTier` grant rather than Stripe. */
  compedAccess: boolean;
};

/**
 * The monthly allowance window for a `FreePaidTier` grant.
 *
 * A grant has no Stripe subscription and therefore no billing period. It
 * still needs *a* period, because without one the usage aggregate is skipped
 * and the account gets an unbounded token allowance — real, uncapped LLM
 * spend with nothing to stop it.
 *
 * So we synthesise a rolling monthly window anchored on the grant date: the
 * grant renews on its own "anniversary" day each month, exactly like a
 * subscription anchored on its start date would. Comped means "free up to
 * the same included allowance", not "unmetered".
 */
export function compedPeriod(
  grantedAt: Date,
  now: Date = new Date(),
): { start: Date; end: Date } {
  // Whole months elapsed since the grant, then corrected: the naive month
  // difference can overshoot by one when `now` is earlier in the month than
  // the anchor day.
  let months =
    (now.getUTCFullYear() - grantedAt.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - grantedAt.getUTCMonth());
  if (months < 0) months = 0;
  if (addMonthsClamped(grantedAt, months) > now && months > 0) months -= 1;

  return {
    start: addMonthsClamped(grantedAt, months),
    end: addMonthsClamped(grantedAt, months + 1),
  };
}

/**
 * Add whole months, clamping the day to the target month's length rather
 * than overflowing. Plain `setUTCMonth` turns 31 Jan + 1 month into 3 March;
 * this gives 28 (or 29) February, which is what an anniversary date means.
 */
function addMonthsClamped(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  // Day 0 of the *next* month is the last day of the target month.
  const daysInTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(date.getUTCDate(), daysInTargetMonth),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

/**
 * Read-only view of a user's billing state. Pure DB reads (User email +
 * Subscription + BillingAccount + FreePaidTier + an LlmUsage aggregate) — never calls the
 * Stripe API, so this is safe to call on every LLM-gated request.
 */
export async function getEntitlements(userId: string): Promise<Entitlements> {
  const profileId = await resolveProfileId(userId);
  const [user, subscription] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.subscription.findUnique({ where: { profileId } }),
  ]);

  // Informational only — does not affect `paid`/`canUseLlm`. This reads the
  // same `role` field that gates the content-management `/admin` CMS area,
  // kept as a separate predicate on purpose so "can manage content" and
  // "gets paid AI features for free" can't drift into meaning the same thing
  // by accident.
  const isAdmin = user?.role === "admin";
  // TODO(entitlements-rewrite, docs/plans/credits-billing-migration.md):
  // `FreePaidTier` was removed from the schema in the credits-billing
  // migration; comped access no longer has a data source here. This is a
  // minimal compile-fix, not a decision that comps are gone — they're meant
  // to come back as a real Stripe subscription with a 100%-off coupon,
  // flowing through this same `subscription` branch with no special case.
  const hasFreePaidTier = false;
  const status = subscription?.status ?? null;
  const paid = hasFreePaidTier || (status !== null && PAID_STATUSES.includes(status));
  const includedUsageMicroUsd = INCLUDED_USAGE_MICRO_USD;

  // NOTE: the subscription period is the *base* item's (see `pickBaseItem`
  // in the webhook), while Stripe resets the metered price's free tier on
  // the *metered* item's period. Those coincide today because both items are
  // created together on one monthly cycle; if that ever stops being true,
  // this window and Stripe's free-tier window drift apart and the two
  // disagree about how many tokens are included.
  const periodStart = subscription?.currentPeriodStart ?? null;
  const periodEnd = subscription?.currentPeriodEnd ?? null;

  let usedUsageMicroUsd = 0;
  let usedTokens = 0;
  if (paid && periodStart && periodEnd) {
    const usage = await prisma.llmUsage.aggregate({
      _sum: { costMicroUsd: true, totalTokens: true },
      where: {
        profileId,
        createdAt: { gte: periodStart, lt: periodEnd },
      },
    });
    // Nulls sum to null (nothing recorded, or — for rows written before cost
    // accounting existed — nothing priced). Both mean "no spend to charge for
    // in this window": the write path has priced every call since, falling back
    // to a deliberately pessimistic rate rather than free when a model is
    // missing from MODEL_PRICES, so a null here can't be current usage
    // escaping the allowance.
    usedUsageMicroUsd = usage._sum.costMicroUsd ?? 0;
    usedTokens = usage._sum.totalTokens ?? 0;
  }

  const remainingUsageMicroUsd = Math.max(includedUsageMicroUsd - usedUsageMicroUsd, 0);

  // The only gate now: subscribed, and within the included (unbilled) soft
  // cap. There's no billed overage to opt into anymore — see plans.ts.
  const canUseLlm = paid && remainingUsageMicroUsd > 0;
  const limitReason: Entitlements["limitReason"] = canUseLlm ? "none" : "included";

  return {
    paid,
    status,
    periodStart,
    periodEnd,
    includedUsageMicroUsd,
    usedUsageMicroUsd,
    remainingUsageMicroUsd,
    usedTokens,
    canUseLlm,
    limitReason,
    isAdmin,
    compedAccess: hasFreePaidTier,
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
 * `UsageLimitError` if they're subscribed but out of included usage.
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
 * Whether a user has been granted free paid tier access by an admin.
 *
 * TODO(entitlements-rewrite, docs/plans/credits-billing-migration.md):
 * `FreePaidTier` was removed from the schema in the credits-billing
 * migration, so this always reports `false` for now — minimal compile-fix,
 * not a decision that comps are gone. Callers (`apps/web/app/you/billing`,
 * the admin free-paid-tier route) are unchanged and out of scope here.
 */
export async function isFreePaidTierUser(_userId: string): Promise<boolean> {
  return false;
}
