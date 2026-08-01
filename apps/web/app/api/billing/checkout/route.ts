import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { createCheckoutSession, type CheckoutReturnPath } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

function isSafeReturnPath(path: string): path is CheckoutReturnPath {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("://");
}

/**
 * Backend-created Checkout Session for a brand-new subscription (see
 * docs/plans/credits-billing-migration.md, "Backend endpoints" #1). Only
 * for a profile with no active subscription — an existing subscriber
 * switches tiers via `/api/billing/switch-tier` instead, since a Checkout
 * Session can only ever create a *new* subscription.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.isAnonymous) {
    return NextResponse.json(
      { error: "anonymous", message: "Create a real account first." },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  const tierId = typeof body?.tierId === "string" ? body.tierId : null;
  const returnPathInput = typeof body?.returnPath === "string" ? body.returnPath : "/you/billing";
  const returnPath: CheckoutReturnPath = isSafeReturnPath(returnPathInput)
    ? returnPathInput
    : "/you/billing";

  if (!tierId) {
    return NextResponse.json({ error: "missing_tier_id" }, { status: 400 });
  }

  const profileId = await resolveProfileId(session.user.id);

  const [tier, billingAccount, existingSubscription] = await Promise.all([
    prisma.priceTier.findUnique({ where: { id: tierId } }),
    prisma.billingAccount.findUnique({ where: { profileId } }),
    prisma.subscription.findUnique({ where: { profileId } }),
  ]);

  if (!tier || !tier.active) {
    return NextResponse.json({ error: "tier_not_found" }, { status: 404 });
  }
  if (existingSubscription && existingSubscription.status !== "canceled") {
    return NextResponse.json({ error: "already_subscribed" }, { status: 409 });
  }

  // Built by hand, not via URL/searchParams — Stripe's `{CHECKOUT_SESSION_ID}`
  // placeholder must survive untouched, and searchParams.set would encode
  // its braces.
  const successUrl = `${appUrl()}/checkout/return?session_id={CHECKOUT_SESSION_ID}&returnPath=${encodeURIComponent(returnPath)}`;
  const cancelUrl = new URL(returnPath, appUrl()).toString();

  const checkoutSession = await createCheckoutSession({
    profileId,
    existingStripeCustomerId: billingAccount?.stripeCustomerId ?? null,
    fallbackEmail: session.user.email,
    priceId: tier.stripePriceId,
    successUrl,
    cancelUrl,
  });

  return NextResponse.json({ url: checkoutSession.url });
}
