import { getEntitlements } from "@repo/billing";
import { getSubscriptionWithTier } from "@repo/db/queries";
import { requestContext } from "./request-context";
import { pricingUrl } from "./site-url";

export type BillingStatus = {
  tierName: string;
  creditsBalance: number;
  tierCredits: number;
  status: string | null;
  periodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  url: string;
};

/**
 * Current credit balance, tier, and renewal date — answers "how many
 * credits do I have?" directly. Mirrors the in-app chat's billing_status
 * tool (@repo/ai's tools.ts) — same two reads, same shape.
 */
export async function getBillingStatus(): Promise<BillingStatus | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const [entitlements, subscription] = await Promise.all([
    getEntitlements(userId),
    getSubscriptionWithTier(userId),
  ]);

  return {
    tierName: subscription?.tier.name ?? "Free",
    creditsBalance: entitlements.creditsBalance,
    tierCredits: subscription?.tier.credits ?? 0,
    status: entitlements.status,
    periodEnd: entitlements.periodEnd,
    cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
    url: pricingUrl(),
  };
}
