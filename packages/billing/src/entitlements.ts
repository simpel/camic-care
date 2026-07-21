import { prisma } from "@repo/db";
import { INCLUDED_TOKENS_PER_PERIOD } from "./plans";
import { NotSubscribedError, TokenLimitError } from "./errors";

/** Subscription statuses that grant access — `past_due` gets a grace period rather than an immediate cutoff. */
const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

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
};

/**
 * Read-only view of a user's billing state. Pure DB reads (Subscription +
 * BillingAccount + an LlmUsage aggregate) — never calls the Stripe API, so
 * this is safe to call on every LLM-gated request.
 */
export async function getEntitlements(userId: string): Promise<Entitlements> {
  const [subscription, billingAccount] = await Promise.all([
    prisma.subscription.findUnique({ where: { userId } }),
    prisma.billingAccount.findUnique({ where: { userId } }),
  ]);

  const status = subscription?.status ?? null;
  const paid = status !== null && PAID_STATUSES.has(status);
  const periodStart = subscription?.currentPeriodStart ?? null;
  const periodEnd = subscription?.currentPeriodEnd ?? null;
  const overageOptIn = billingAccount?.overageOptIn ?? false;
  const includedTokens = INCLUDED_TOKENS_PER_PERIOD;

  let usedTokens = 0;
  if (paid && periodStart && periodEnd) {
    const usage = await prisma.llmUsage.aggregate({
      _sum: { totalTokens: true },
      where: {
        userId,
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
  };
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
