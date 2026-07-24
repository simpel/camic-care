import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma, prisma, type BillingAccount } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getBasePriceId, getMeteredPriceId, getStripe } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

async function findOrCreateBillingAccount(
  profileId: string,
  email: string,
): Promise<BillingAccount> {
  const existing = await prisma.billingAccount.findUnique({ where: { profileId } });
  if (existing) return existing;

  const stripe = getStripe();
  const customer = await stripe.customers.create({
    email,
    metadata: { profileId },
  });

  try {
    return await prisma.billingAccount.create({
      data: { profileId, stripeCustomerId: customer.id },
    });
  } catch (err) {
    // Lost a race with a concurrent request that created the BillingAccount
    // first (profileId is unique) — re-read instead of failing. The extra
    // Stripe customer we just created is orphaned but harmless.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const account = await prisma.billingAccount.findUnique({ where: { profileId } });
      if (account) return account;
    }
    throw err;
  }
}

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.isAnonymous) {
    return NextResponse.json(
      {
        error: "anonymous",
        message: "Create a real account first, then subscribe.",
      },
      { status: 403 },
    );
  }

  const profileId = await resolveProfileId(session.user.id);
  const billingAccount = await findOrCreateBillingAccount(profileId, session.user.email);

  const stripe = getStripe();
  const base = appUrl();
  const checkoutSession = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: billingAccount.stripeCustomerId,
    line_items: [
      { price: getBasePriceId(), quantity: 1 },
      // Metered prices can't carry a quantity — usage is reported separately.
      { price: getMeteredPriceId() },
    ],
    success_url: `${base}/you/billing?checkout=success`,
    cancel_url: `${base}/pricing`,
    subscription_data: {
      metadata: { profileId },
    },
  });

  return NextResponse.json({ url: checkoutSession.url });
}
