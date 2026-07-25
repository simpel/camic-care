import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { INCLUDED_TOKENS_PER_PERIOD } from "./plans";
import { NotSubscribedError, TokenLimitError } from "./errors";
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
  includedTokens: number;
  usedTokens: number;
  remainingTokens: number;
  overageOptIn: boolean;
  canUseLlm: boolean;
  isAdmin: boolean;
};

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
  const periodStart = subscription?.currentPeriodStart ?? null;
  const periodEnd = subscription?.currentPeriodEnd ?? null;
  const overageOptIn = billingAccount?.overageOptIn ?? false;
  const includedTokens = INCLUDED_TOKENS_PER_PERIOD;

  let usedTokens = 0;
  if (paid && periodStart && periodEnd) {
    const usage = await prisma.llmUsage.aggregate({
      _sum: { totalTokens: true },
      where: {
        profileId,
        createdAt: { gte: periodStart, lt: periodEnd },
      },
    });
    usedTokens = usage._sum.totalTokens ?? 0;
  }

  const remainingTokens = Math.max(includedTokens - usedTokens, 0);
  const canUseLlm = paid && (remainingTokens > 0 || overageOptIn);

  return {
    paid,
    status,
    periodStart,
    periodEnd,
    includedTokens,
    usedTokens,
    remainingTokens,
    overageOptIn,
    canUseLlm,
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
 * `TokenLimitError` if they're subscribed but out of included tokens (and
 * haven't opted into overage).
 */
export async function assertLlmAllowed(userId: string): Promise<Entitlements> {
  const entitlements = await getEntitlements(userId);

  if (!entitlements.paid) {
    throw new NotSubscribedError();
  }
  if (!entitlements.canUseLlm) {
    throw new TokenLimitError(undefined, entitlements.periodEnd);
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
