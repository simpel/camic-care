import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { createTopUpCheckoutSession, type CheckoutReturnPath } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";
}

function isSafeReturnPath(path: string): path is CheckoutReturnPath {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("://");
}

/**
 * Backend-created `mode: "payment"` Checkout Session for a one-off credit
 * top-up. Unlike `/api/billing/checkout`, there's no "already subscribed"
 * guard — a top-up is always allowed, subscribed or not, since it's
 * additive rather than a plan state.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const packId = typeof body?.packId === "string" ? body.packId : null;
  const returnPathInput = typeof body?.returnPath === "string" ? body.returnPath : "/account/billing";
  const returnPath: CheckoutReturnPath = isSafeReturnPath(returnPathInput) ? returnPathInput : "/account/billing";

  if (!packId) {
    return NextResponse.json({ error: "missing_pack_id" }, { status: 400 });
  }

  const profileId = await resolveProfileId(session.user.id);

  const [pack, billingAccount] = await Promise.all([
    prisma.creditPack.findUnique({ where: { id: packId } }),
    prisma.billingAccount.findUnique({ where: { profileId } }),
  ]);

  if (!pack || !pack.active) {
    return NextResponse.json({ error: "pack_not_found" }, { status: 404 });
  }

  const successUrl = `${appUrl()}/checkout/return?session_id={CHECKOUT_SESSION_ID}&returnPath=${encodeURIComponent(returnPath)}&kind=topup&credits=${pack.credits}`;
  const cancelUrl = new URL(returnPath, appUrl()).toString();

  const checkoutSession = await createTopUpCheckoutSession({
    profileId,
    existingStripeCustomerId: billingAccount?.stripeCustomerId ?? null,
    fallbackEmail: session.user.email,
    priceId: pack.stripePriceId,
    creditPackId: pack.id,
    credits: pack.credits,
    successUrl,
    cancelUrl,
  });

  return NextResponse.json({ url: checkoutSession.url });
}
