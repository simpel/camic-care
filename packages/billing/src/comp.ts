import type Stripe from "stripe";

/**
 * The admin "free paid tier" grant/revoke flow (`apps/web/app/api/admin/
 * users/[userId]/free-paid-tier/route.ts`) creates a real Stripe subscription
 * against this fixed 100%-off-forever coupon rather than a synthetic local
 * entitlement — see docs/plans/credits-billing-migration.md. `Subscription`
 * has no local "this is a comp" column (the plan's data model is closed, no
 * schema change for this), so telling a comp apart from a normal paying
 * subscription always means asking Stripe, never the local DB.
 *
 * A fixed id also makes coupon creation idempotent (retrying never creates a
 * duplicate coupon) — see `getOrCreateCompCoupon` in the admin route.
 */
export const COMP_COUPON_ID = "comp-100-off-forever";

/**
 * Whether a Stripe subscription actually carries the comp coupon.
 *
 * Requires the subscription to have been fetched with
 * `expand: ["discounts"]` — without it, `discounts` entries are bare string
 * ids and this can't tell (and conservatively returns `false`, not `true`,
 * since the callers that matter — the revoke endpoint and the admin users
 * list — must never treat an unknown state as "safe to cancel"/"comped").
 *
 * Shared by the revoke endpoint (must not cancel a paying customer's real
 * subscription just because *some* subscription exists) and the admin users
 * list page (must not offer a "revoke free access" action against a real
 * subscriber either).
 */
export function isCompSubscription(subscription: Stripe.Subscription): boolean {
  return subscription.discounts.some((discount) => {
    if (typeof discount === "string") return false; // not expanded — can't tell
    // The coupon a Discount was created from lives at `source.coupon` (the
    // `Discount.Source` union's `"coupon"` variant), not directly on the
    // Discount itself.
    const coupon = discount.source?.coupon;
    const couponId = typeof coupon === "string" ? coupon : coupon?.id;
    return couponId === COMP_COUPON_ID;
  });
}
