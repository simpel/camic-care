import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { Prisma, prisma } from "@repo/db";
import { getStripe } from "@repo/billing";

// Event types that carry (directly or indirectly) a subscription we need to
// resync locally. We always re-fetch the subscription from Stripe rather
// than trust the webhook payload, so all four are handled identically once
// we've extracted a subscription id.
const SUBSCRIPTION_SYNC_EVENTS = new Set<Stripe.Event["type"]>([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
]);

/** Pull the relevant subscription id out of an event's payload, if any. */
function extractSubscriptionId(event: Stripe.Event): string | null {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const sub = session.subscription;
      return typeof sub === "string" ? sub : (sub?.id ?? null);
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      return subscription.id;
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const sub = invoice.parent?.subscription_details?.subscription;
      return typeof sub === "string" ? sub : (sub?.id ?? null);
    }
    default:
      return null;
  }
}

/** The subscription item that isn't the metered usage item — carries the plan's price + billing period. */
function pickBaseItem(subscription: Stripe.Subscription): Stripe.SubscriptionItem {
  const items = subscription.items.data;
  return items.find((item) => item.price.recurring?.usage_type !== "metered") ?? items[0]!;
}

async function resolveProfileId(subscription: Stripe.Subscription): Promise<string | null> {
  // New checkouts stamp the profileId into subscription metadata.
  const metadataProfileId = subscription.metadata.profileId;
  if (metadataProfileId) return metadataProfileId;

  // Fallback for subscriptions created before the Profile split (metadata may
  // still carry a userId, and the BillingAccount is now keyed by profileId):
  // look it up by the Stripe customer, which every checkout creates.
  const customerId =
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const billingAccount = await prisma.billingAccount.findUnique({
    where: { stripeCustomerId: customerId },
  });
  return billingAccount?.profileId ?? null;
}

async function syncSubscription(subscriptionId: string): Promise<void> {
  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);

  const profileId = await resolveProfileId(subscription);
  if (!profileId) {
    console.error(
      `[stripe-webhook] could not resolve profileId for subscription ${subscription.id} (customer ${
        typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id
      })`,
    );
    return;
  }

  const baseItem = pickBaseItem(subscription);

  await prisma.subscription.upsert({
    where: { profileId },
    create: {
      id: subscription.id,
      profileId,
      status: subscription.status,
      priceId: baseItem.price.id,
      currentPeriodStart: new Date(baseItem.current_period_start * 1000),
      currentPeriodEnd: new Date(baseItem.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
    },
    update: {
      id: subscription.id,
      status: subscription.status,
      priceId: baseItem.price.id,
      currentPeriodStart: new Date(baseItem.current_period_start * 1000),
      currentPeriodEnd: new Date(baseItem.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
    },
  });
}

export async function POST(request: Request) {
  // Read the raw body BEFORE anything else touches the request — signature
  // verification needs the exact bytes Stripe signed.
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("[stripe-webhook] STRIPE_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "not_configured" }, { status: 400 });
  }
  if (!signature) {
    return NextResponse.json({ error: "missing_signature" }, { status: 400 });
  }

  const stripe = getStripe();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(payload, signature, webhookSecret);
  } catch (err) {
    console.error("[stripe-webhook] signature verification failed", err);
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  // Idempotency: record the event id first. A unique-violation means we've
  // already processed it, so return 200 immediately without redoing work.
  try {
    await prisma.stripeWebhookEvent.create({
      data: { id: event.id, type: event.type },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ received: true, duplicate: true });
    }
    throw err;
  }

  if (SUBSCRIPTION_SYNC_EVENTS.has(event.type)) {
    const subscriptionId = extractSubscriptionId(event);
    if (!subscriptionId) {
      console.error(`[stripe-webhook] no subscription id found on ${event.type} (${event.id})`);
      return NextResponse.json({ received: true });
    }
    try {
      await syncSubscription(subscriptionId);
    } catch (err) {
      console.error(`[stripe-webhook] failed to sync subscription for ${event.type} (${event.id})`, err);
      // Already recorded as processed above; don't make Stripe retry forever
      // for an error that's likely to be permanent (bad data, missing user).
    }
  }

  return NextResponse.json({ received: true });
}
