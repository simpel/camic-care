import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getStripe, switchTier } from "@repo/billing";
import { auth } from "@/lib/auth";

/**
 * Direct backend tier switch for an existing subscriber — no Stripe
 * redirect (see docs/plans/credits-billing-migration.md, "Backend
 * endpoints" #2). Does not write `creditsBalance` itself: that happens
 * asynchronously off the `customer.subscription.updated` webhook, the same
 * single path a Portal-initiated change or a redelivery also goes through.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const tierId = typeof body?.tierId === "string" ? body.tierId : null;
  if (!tierId) {
    return NextResponse.json({ error: "missing_tier_id" }, { status: 400 });
  }

  const profileId = await resolveProfileId(session.user.id);

  const [newTier, currentSubscription] = await Promise.all([
    prisma.priceTier.findUnique({ where: { id: tierId } }),
    prisma.subscription.findUnique({ where: { profileId }, include: { tier: true } }),
  ]);

  if (!newTier || !newTier.active) {
    return NextResponse.json({ error: "tier_not_found" }, { status: 404 });
  }
  if (!currentSubscription || currentSubscription.status === "canceled") {
    return NextResponse.json({ error: "no_active_subscription" }, { status: 409 });
  }
  if (currentSubscription.tierId === newTier.id) {
    return NextResponse.json({ error: "same_tier" }, { status: 409 });
  }

  const stripeSubscription = await getStripe().subscriptions.retrieve(currentSubscription.id);
  const currentItem = stripeSubscription.items.data[0];
  if (!currentItem) {
    return NextResponse.json({ error: "subscription_item_not_found" }, { status: 500 });
  }

  const direction = newTier.unitAmountCents > currentSubscription.tier.unitAmountCents
    ? "upgrade"
    : "downgrade";

  const existingScheduleId =
    typeof stripeSubscription.schedule === "string"
      ? stripeSubscription.schedule
      : (stripeSubscription.schedule?.id ?? null);

  await switchTier({
    subscriptionId: currentSubscription.id,
    currentItemId: currentItem.id,
    currentPriceId: currentItem.price.id,
    newPriceId: newTier.stripePriceId,
    direction,
    existingScheduleId,
  });

  return NextResponse.json({ direction });
}
