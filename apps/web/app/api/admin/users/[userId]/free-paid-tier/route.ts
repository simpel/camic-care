import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import {
  COMP_COUPON_ID,
  getStripe,
  handleSubscriptionUpdated,
  isCompSubscription,
  syncSubscriptionById,
} from "@repo/billing";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Admin "free paid tier" grant/revoke — rewritten for the credits-billing
 * model (docs/plans/credits-billing-migration.md). `FreePaidTier` no longer
 * exists: a comp is a real Stripe subscription against a 100%-off-forever
 * coupon, flowing through the exact same webhook/credits machinery as any
 * paying subscriber. There is no separate entitlement branch — granting a
 * comp just means creating that subscription; revoking it means cancelling
 * it, same as any other cancellation.
 */

/** Find-or-create the 100%-off-forever coupon used for every admin comp
 * grant. A fixed id makes this idempotent — retrying never creates a
 * duplicate coupon. */
async function getOrCreateCompCoupon(): Promise<string> {
  const stripe = getStripe();
  try {
    const existing = await stripe.coupons.retrieve(COMP_COUPON_ID);
    return existing.id;
  } catch {
    // Not found (or a transient lookup failure) — fall through to create.
  }
  const created = await stripe.coupons.create({
    id: COMP_COUPON_ID,
    percent_off: 100,
    duration: "forever",
    name: "Admin comp (100% off, forever)",
  });
  return created.id;
}

/** The tier a comp subscription is created against — the lowest-priced
 * active tier, since the coupon makes the actual price irrelevant. */
async function getCompTier() {
  const tier = await prisma.priceTier.findFirst({
    where: { active: true },
    orderBy: { unitAmountCents: "asc" },
  });
  if (!tier) {
    throw new Error("No active PriceTier found — has the catalog sync/bootstrap run yet?");
  }
  return tier;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    await requireAdmin();

    const { userId } = await params;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    const profileId = await resolveProfileId(userId);

    const [billingAccount, existingSubscription, compTier] = await Promise.all([
      prisma.billingAccount.findUnique({ where: { profileId } }),
      prisma.subscription.findUnique({ where: { profileId } }),
      getCompTier(),
    ]);

    if (existingSubscription && existingSubscription.status !== "canceled") {
      return Response.json({ error: "already_subscribed" }, { status: 409 });
    }

    const stripe = getStripe();

    // Reuse an existing Stripe Customer (e.g. re-comping after a previous
    // subscription was cancelled) so Stripe doesn't create a duplicate.
    const customerId =
      billingAccount?.stripeCustomerId ??
      (
        await stripe.customers.create({
          email: user.email,
          metadata: { profileId },
        })
      ).id;

    if (!billingAccount) {
      await prisma.billingAccount.upsert({
        where: { profileId },
        create: { profileId, stripeCustomerId: customerId },
        update: { stripeCustomerId: customerId },
      });
    }

    const couponId = await getOrCreateCompCoupon();

    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: compTier.stripePriceId }],
      discounts: [{ coupon: couponId }],
      metadata: { profileId, comp: "true" },
    });

    // Subscriptions created directly via the API still fire
    // `customer.subscription.created`, but that event type has no
    // credits-aware handler in the webhook dispatch (it only moves
    // status/period fields — see apps/web/app/api/stripe/webhook/route.ts).
    // Grant the initial credits synchronously here instead, the same
    // recovery-sync pattern `reconcileCheckoutSession` uses for a
    // checkout-originated subscription.
    const outcome = await handleSubscriptionUpdated(subscription.id);
    if (outcome !== "synced") {
      console.error(
        `[admin/free-paid-tier] comp subscription ${subscription.id} for profile ${profileId} did not sync (outcome=${outcome})`,
      );
    }

    return Response.json({
      success: true,
      user: { id: user.id, email: user.email, paid: true },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error granting free paid tier:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    await requireAdmin();

    const { userId } = await params;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    const profileId = await resolveProfileId(userId);
    const subscription = await prisma.subscription.findUnique({ where: { profileId } });

    if (!subscription || subscription.status === "canceled") {
      return Response.json({ success: true, revoked: true });
    }

    const stripe = getStripe();

    // Distinguish a comp from a real paying subscription before cancelling
    // anything. `Subscription` carries no local flag for this, so the check
    // has to go to Stripe: re-fetch the subscription (never trust what's
    // cached locally) with its discounts expanded, and only proceed if the
    // fixed comp coupon is actually applied. Revoking free access must never
    // be able to cancel a paying customer's real subscription.
    const stripeSubscription = await stripe.subscriptions.retrieve(subscription.id, {
      expand: ["discounts"],
    });
    if (!isCompSubscription(stripeSubscription)) {
      return Response.json({ error: "not_a_comp_subscription" }, { status: 409 });
    }

    await stripe.subscriptions.cancel(subscription.id);

    // Same synchronous-recovery reasoning as the grant path above: don't
    // wait on `customer.subscription.deleted` to reflect the cancellation
    // locally. `syncSubscriptionById` only moves `status` — creditsBalance
    // is deliberately left untouched on cancellation either way.
    await syncSubscriptionById(subscription.id);

    return Response.json({
      success: true,
      revoked: true,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error revoking free paid tier:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
