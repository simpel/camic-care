import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma, prisma, type BillingAccount } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getBasePriceId, getEntitlements, getMeteredPriceId, getStripe } from "@repo/billing";
import { auth } from "@/lib/auth";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

/**
 * Stripe Tax must be enabled on the account, with registrations for the
 * relevant jurisdictions, before `automatic_tax` can be used — turning it on
 * first makes Checkout fail outright. So it's opt-in via the environment: set
 * `STRIPE_AUTOMATIC_TAX=true` once the account is configured.
 *
 * Selling digital services to EU consumers, VAT is charged at the customer's
 * local rate and is a legal obligation, not an optimisation. While this is
 * off, the price is booked with no tax line and any VAT owed comes out of
 * margin. See docs/stripe-implementation-review.md.
 */
function automaticTaxEnabled(): boolean {
  return process.env.STRIPE_AUTOMATIC_TAX === "true";
}

async function findOrCreateBillingAccount(
  profileId: string,
  email: string,
): Promise<BillingAccount> {
  const existing = await prisma.billingAccount.findUnique({ where: { profileId } });
  if (existing) return existing;

  const stripe = getStripe();
  const customer = await stripe.customers.create(
    { email, metadata: { profileId } },
    // Converge concurrent requests on a single customer, rather than creating
    // one per request and orphaning whichever loses the race below.
    { idempotencyKey: `billing-account:${profileId}` },
  );

  try {
    return await prisma.billingAccount.create({
      data: { profileId, stripeCustomerId: customer.id },
    });
  } catch (err) {
    // Lost a race with a concurrent request that created the BillingAccount
    // first (profileId is unique) — re-read instead of failing. Thanks to the
    // idempotency key above both requests got the *same* Stripe customer, so
    // there's no longer an orphan left behind.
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

  // Never start a second checkout for someone already subscribed. Without
  // this, a stale tab or a double-click buys a second subscription on the
  // same customer — and because the local mirror is one row per profile, the
  // second overwrites the first, so the duplicate is invisible from inside
  // the product while Stripe happily bills for both.
  const [entitlements, subscription] = await Promise.all([
    getEntitlements(session.user.id),
    prisma.subscription.findUnique({ where: { profileId } }),
  ]);
  if (entitlements.paid && subscription) {
    return NextResponse.json(
      {
        error: "already_subscribed",
        message: "You're already subscribed. Manage your plan from the billing portal.",
      },
      { status: 409 },
    );
  }

  const billingAccount = await findOrCreateBillingAccount(profileId, session.user.email);

  const stripe = getStripe();
  const base = appUrl();
  const checkoutSession = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: billingAccount.stripeCustomerId,
    // Ties the session back to the profile on return without trusting
    // anything the browser hands us.
    client_reference_id: profileId,
    line_items: [
      { price: getBasePriceId(), quantity: 1 },
      // Metered prices can't carry a quantity — usage is reported separately.
      { price: getMeteredPriceId() },
    ],
    // The session id lets /you/billing confirm the outcome on return rather
    // than asking the user to refresh until the webhook lands — and doubles
    // as a recovery path if that webhook is dropped entirely.
    success_url: `${base}/you/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/pricing`,
    subscription_data: {
      metadata: { profileId },
    },
    ...(automaticTaxEnabled()
      ? {
          automatic_tax: { enabled: true },
          tax_id_collection: { enabled: true },
          billing_address_collection: "required" as const,
          // Required alongside automatic_tax on an existing customer: lets
          // Checkout save the collected address back, so renewal invoices are
          // taxed correctly too.
          customer_update: { address: "auto" as const, name: "auto" as const },
        }
      : {}),
  });

  return NextResponse.json({ url: checkoutSession.url });
}
