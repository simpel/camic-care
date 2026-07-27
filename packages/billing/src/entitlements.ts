import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import {
  INCLUDED_USAGE_MICRO_USD,
  OVERAGE_CAP_CHOICES_CENTS,
  maxPeriodChargeCents,
  usageCapMicroUsd,
} from "./plans";
import { NotSubscribedError, UsageLimitError } from "./errors";
import { isFreeFeature, type Feature } from "./features";

/** Subscription statuses that grant access — `past_due` gets a grace period rather than an immediate cutoff. */
export const PAID_STATUSES: readonly string[] = ["active", "trialing", "past_due"];

/**
 * Comma-separated allowlist (`ADMIN_EMAILS` in the environment) of emails
 * with `User.role === "admin"`-style access to the `/admin` CMS. This is
 * informational only — being an admin email grants **no** paid features by
 * itself. An admin who wants paid access needs the same explicit grant
 * anyone else would (a `FreePaidTier` row), kept separate on purpose so
 * "can manage content" and "gets paid AI features for free" can't drift
 * into meaning the same thing by accident.
 */
const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);

export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && ADMIN_EMAILS.has(email.toLowerCase());
}

/**
 * Prisma `Profile` where-clause matching anyone who counts as "paid": a
 * real subscription in a paid status, or an explicit `FreePaidTier` grant.
 * Deliberately excludes `ADMIN_EMAILS` (see `isAdminEmail`) — shared so
 * every batch job (the report/reminder/prompt crons) uses the exact same
 * definition of "paid" as `getEntitlements`, instead of each re-deriving
 * it from `Subscription` alone.
 */
export function paidProfileWhere(): Prisma.ProfileWhereInput {
  return {
    OR: [
      { subscription: { status: { in: [...PAID_STATUSES] } } },
      { freePaidTier: { isNot: null } },
    ],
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
  /** Whether the subscriber has turned extra (billable) usage on. Off by
   * default — see plans.ts. */
  overageOptIn: boolean;
  /** Their chosen limit on extra spend per period, in USD cents; null when
   * extra usage is off. */
  overageCapCents: number | null;
  /** The point usage stops even with extra usage on (included allowance +
   * what their limit buys), in micro-USD. Null when extra usage is off, where
   * the included allowance is itself the stop. */
  usageCapMicroUsd: number | null;
  /** The most this period can be charged, in USD cents: the base fee, plus
   * their limit when extra usage is on. */
  maxPeriodChargeCents: number;
  canUseLlm: boolean;
  /**
   * Why `canUseLlm` is false, when it's a spend limit rather than a missing
   * subscription — so callers can say which wall was hit instead of one
   * generic "out of usage". `"none"` whenever usage is still allowed.
   */
  limitReason: "none" | "included" | "cap";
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
  const [user, subscription, billingAccount, freePaidTier] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    prisma.subscription.findUnique({ where: { profileId } }),
    prisma.billingAccount.findUnique({ where: { profileId } }),
    prisma.freePaidTier.findUnique({ where: { profileId } }),
  ]);

  // Informational only — does not affect `paid`/`canUseLlm` (see
  // `isAdminEmail`'s docs). An admin gets paid features only via the same
  // `FreePaidTier` grant anyone else would need.
  const isAdmin = isAdminEmail(user?.email);
  const hasFreePaidTier = !!freePaidTier;
  const status = subscription?.status ?? null;
  const paid = hasFreePaidTier || (status !== null && PAID_STATUSES.includes(status));
  const overageOptIn = billingAccount?.overageOptIn ?? false;
  // A row opted in with no chosen limit shouldn't exist (the action requires
  // one), but if it does, the smallest choice is the safe reading of an
  // ambiguous authorization — never "no limit".
  const overageCapCents = overageOptIn
    ? (billingAccount?.overageCapCents ?? Math.min(...OVERAGE_CAP_CHOICES_CENTS))
    : null;
  const includedUsageMicroUsd = INCLUDED_USAGE_MICRO_USD;
  const capMicroUsd = overageCapCents === null ? null : usageCapMicroUsd(overageCapCents);

  // A real subscription's period wins; a comped grant falls back to a
  // synthetic monthly window anchored on the grant date. Without that
  // fallback a grant has no period at all, the usage aggregate below is
  // skipped, and the account can spend without limit.
  //
  // NOTE: the subscription period is the *base* item's (see `pickBaseItem`
  // in the webhook), while Stripe resets the metered price's free tier on
  // the *metered* item's period. Those coincide today because both items are
  // created together on one monthly cycle; if that ever stops being true,
  // this window and Stripe's free-tier window drift apart and the two
  // disagree about how many tokens are included.
  const comped = !subscription && freePaidTier ? compedPeriod(freePaidTier.createdAt) : null;
  const periodStart = subscription?.currentPeriodStart ?? comped?.start ?? null;
  const periodEnd = subscription?.currentPeriodEnd ?? comped?.end ?? null;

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

  // Three gates in order: subscribed, then the included allowance, then —
  // only for someone who turned extra usage on — their own spend limit. The
  // limit is what makes "on" safe: without it, opting in authorized an
  // unbounded charge.
  const withinCap = capMicroUsd !== null && usedUsageMicroUsd < capMicroUsd;
  const canUseLlm = paid && (remainingUsageMicroUsd > 0 || withinCap);
  const limitReason: Entitlements["limitReason"] = canUseLlm
    ? "none"
    : overageOptIn
      ? "cap"
      : "included";

  return {
    paid,
    status,
    periodStart,
    periodEnd,
    includedUsageMicroUsd,
    usedUsageMicroUsd,
    remainingUsageMicroUsd,
    usedTokens,
    overageOptIn,
    overageCapCents,
    usageCapMicroUsd: capMicroUsd,
    maxPeriodChargeCents: maxPeriodChargeCents(overageCapCents ?? 0),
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
 * `UsageLimitError` if they're subscribed but out of included tokens (and
 * haven't opted into overage).
 */
export async function assertLlmAllowed(userId: string): Promise<Entitlements> {
  const entitlements = await getEntitlements(userId);

  if (!entitlements.paid) {
    throw new NotSubscribedError();
  }
  if (!entitlements.canUseLlm) {
    // Which wall was hit matters to the caller's copy: "your included usage
    // ran out, extra usage is available" is a different message from "you've
    // reached the extra-spend limit you set".
    // `limitReason` is never "none" here — canUseLlm being false with a paid
    // subscription means one of the two spend walls — but the type allows it,
    // so narrow rather than assert.
    throw new UsageLimitError(
      undefined,
      entitlements.periodEnd,
      entitlements.limitReason === "cap" ? "cap" : "included",
    );
  }

  return entitlements;
}

/**
 * Whether a user has been granted free paid tier access by an admin.
 */
export async function isFreePaidTierUser(userId: string): Promise<boolean> {
  const profileId = await resolveProfileId(userId);
  const freePaidTier = await prisma.freePaidTier.findUnique({
    where: { profileId },
  });
  return !!freePaidTier;
}
