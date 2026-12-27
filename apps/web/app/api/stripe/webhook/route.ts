import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { Prisma, prisma } from "@repo/db";
import {
  CATALOG_SYNC_EVENTS,
  getStripe,
  handleCatalogEvent,
  handleCheckoutSessionCompleted,
  handleSubscriptionUpdated,
  handleTopUpCheckoutSessionCompleted,
  syncNewSubscriptionByIdWithInitialGrant,
  syncSubscriptionById,
} from "@repo/billing";

// Event types that carry (directly or indirectly) a subscription we need to
// resync locally. We always re-fetch the subscription from Stripe rather
// than trust the webhook payload, so all of them are handled identically
// once we've extracted a subscription id.
//
// Keep this in sync with the event types the endpoint is *subscribed* to in
// Stripe. The Vercel native integration owns that configuration (see
// packages/billing/AGENTS.md), so handling an event here does nothing until
// the destination is also subscribed to it — and vice versa.
const SUBSCRIPTION_SYNC_EVENTS = new Set<Stripe.Event["type"]>([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  // A paused subscription reports status `paused`, which isn't in
  // PAID_STATUSES, so access is revoked; without `resumed` nothing restored
  // it until some unrelated event happened to fire.
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
  // Payment outcomes move `status` (active <-> past_due <-> unpaid), which is
  // what PAID_STATUSES gates on. `invoice.paid` is the canonical "they're
  // current again" signal; without it, recovery from past_due depended on an
  // incidental customer.subscription.updated arriving.
  "invoice.paid",
  "invoice.payment_failed",
  // SCA is mandatory in the EU — a customer stuck on 3DS needs their status
  // reflected locally rather than silently keeping access.
  "invoice.payment_action_required",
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
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
    case "customer.subscription.trial_will_end": {
      const subscription = event.data.object as Stripe.Subscription;
      return subscription.id;
    }
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.payment_action_required": {
      const invoice = event.data.object as Stripe.Invoice;
      const sub = invoice.parent?.subscription_details?.subscription;
      return typeof sub === "string" ? sub : (sub?.id ?? null);
    }
    default:
      return null;
  }
}

/** Stamp an event as fully handled so redeliveries short-circuit. */
async function markCompleted(eventId: string): Promise<void> {
  await prisma.stripeWebhookEvent.update({
    where: { id: eventId },
    data: { completedAt: new Date() },
  });
}

export async function POST(request: Request) {
  // Read the raw body BEFORE anything else touches the request — signature
  // verification needs the exact bytes Stripe signed.
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    // Our own misconfiguration, not a bad request. A 5xx makes Stripe retry
    // (so events survive a bad deploy) and surfaces as a server error in the
    // dashboard, instead of looking like Stripe sent us something invalid.
    console.error("[stripe-webhook] STRIPE_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "not_configured" }, { status: 500 });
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

  // Idempotency, in two steps.
  //
  // Claim the event id first, so two concurrent deliveries can't both do the
  // work. But a claim is NOT a completion: `completedAt` is stamped only
  // after the work succeeds, and a failure returns 5xx so Stripe redelivers.
  // Previously the row was written up front and every error was swallowed
  // with a 200, which made any transient failure permanent — a dropped
  // `customer.subscription.deleted` left a cancelled user with paid access
  // indefinitely, with nothing but a log line to show for it.
  try {
    await prisma.stripeWebhookEvent.create({
      data: { id: event.id, type: event.type, attempts: 1 },
    });
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
      throw err;
    }
    // Already claimed. If it also completed, this is a duplicate delivery and
    // there's nothing to do. If it didn't, a previous attempt failed and this
    // redelivery takes over the claim.
    const claimed = await prisma.stripeWebhookEvent.findUnique({ where: { id: event.id } });
    if (claimed?.completedAt) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    const attempts = (claimed?.attempts ?? 0) + 1;
    await prisma.stripeWebhookEvent.update({ where: { id: event.id }, data: { attempts } });
    console.warn(`[stripe-webhook] retrying ${event.type} (${event.id}), attempt ${attempts}`);
  }

  // A one-off top-up Checkout Session (mode: "payment") also fires
  // `checkout.session.completed`, but it's not a subscription event —
  // `extractSubscriptionId` would return null for it and the block below
  // would just log "no subscription id" and no-op. Branch on `session.mode`
  // and handle it entirely separately, short-circuiting before
  // SUBSCRIPTION_SYNC_EVENTS ever sees it.
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode === "payment") {
      try {
        const outcome = await handleTopUpCheckoutSessionCompleted(session);
        if (outcome === "unattributable") {
          console.error(`[stripe-webhook] could not resolve a profile for top-up session ${session.id}`);
        } else if (outcome === "not_ready") {
          console.warn(`[stripe-webhook] top-up session ${session.id} completed but not yet paid`);
        } else if (outcome === "no_billing_account") {
          // Paid, attributable, and still ungrantable — the buyer has no
          // BillingAccount row to credit (already logged in detail by the
          // handler). Not retryable: nothing about redelivering the event
          // creates the missing row. Complete the claim rather than parking
          // it in Stripe's retry queue for three days, and rely on the error
          // log to drive a manual grant or refund.
          console.error(
            `[stripe-webhook] top-up session ${session.id} paid but not granted — no BillingAccount for the buyer`,
          );
        }
      } catch (err) {
        console.error(`[stripe-webhook] failed to grant top-up for session ${session.id} (${event.id})`, err);
        return NextResponse.json({ error: "topup_grant_failed" }, { status: 500 });
      }
      await markCompleted(event.id);
      return NextResponse.json({ received: true });
    }
  }

  if (SUBSCRIPTION_SYNC_EVENTS.has(event.type)) {
    const subscriptionId = extractSubscriptionId(event);
    if (!subscriptionId) {
      // Nothing to sync, and nothing a retry would change (e.g. a one-off
      // invoice with no subscription). Complete it so it isn't redelivered.
      console.warn(`[stripe-webhook] no subscription id on ${event.type} (${event.id})`);
      await markCompleted(event.id);
      return NextResponse.json({ received: true });
    }

    try {
      // Four event types have their own credits-aware handlers (see
      // docs/plans/credits-billing-migration.md, "Webhook handler design");
      // everything else in SUBSCRIPTION_SYNC_EVENTS only ever moves
      // status/period fields and goes through the plain sync with no credits
      // side effect.
      let outcome: Awaited<ReturnType<typeof syncSubscriptionById>>;
      if (event.type === "checkout.session.completed") {
        // The completed event's payload *is* the Checkout Session, so no
        // extra Stripe fetch is needed to get to it.
        outcome = await handleCheckoutSessionCompleted(
          event.data.object as Stripe.Checkout.Session,
        );
      } else if (event.type === "customer.subscription.updated") {
        outcome = await handleSubscriptionUpdated(subscriptionId);
      } else if (event.type === "customer.subscription.created") {
        // Defensive reconciliation for `free-tier.ts`'s synchronous
        // signup-time enrollment (see packages/billing/AGENTS.md): if the
        // signup path crashed after `stripe.subscriptions.create()` but
        // before its own local write, this is the only thing that ever
        // grants the initial credits. Grant-aware rather than the plain sync
        // below, but still idempotent with the synchronous write via
        // `resolveAndUpsertSubscription`'s `previous` check — replaying this
        // for an already-synced subscription (including an ordinary
        // Payment-Link paid signup, which also emits this event) is a no-op.
        outcome = await syncNewSubscriptionByIdWithInitialGrant(
          subscriptionId,
          `stripe:${event.id}`,
        );
      } else {
        // Includes customer.subscription.deleted: cancellation only syncs
        // `status`, leaving creditsBalance untouched on purpose.
        outcome = await syncSubscriptionById(subscriptionId);
      }
      // Both non-"synced" outcomes are terminal, not retryable: an
      // unattributable subscription stays unattributable, and an event about
      // a superseded subscription must never be applied. Log and complete.
      if (outcome === "unattributable") {
        console.error(
          `[stripe-webhook] could not resolve a profile for subscription ${subscriptionId} (${event.type})`,
        );
      } else if (outcome === "superseded") {
        console.warn(
          `[stripe-webhook] ignoring ${event.type} for superseded subscription ${subscriptionId}`,
        );
      }
    } catch (err) {
      // Leave the claim incomplete and ask Stripe to redeliver. Stripe retries
      // with backoff for up to ~3 days and then gives up — a bounded safety
      // net, and exactly the right behaviour for a transient Stripe/DB error.
      console.error(
        `[stripe-webhook] failed to sync subscription for ${event.type} (${event.id})`,
        err,
      );
      return NextResponse.json({ error: "sync_failed" }, { status: 500 });
    }
  }

  if (CATALOG_SYNC_EVENTS.has(event.type)) {
    try {
      await handleCatalogEvent(event);
    } catch (err) {
      // Same retry discipline as the subscription-sync path above: leave the
      // claim incomplete and let Stripe redeliver rather than silently
      // dropping a catalog change.
      console.error(
        `[stripe-webhook] failed to sync catalog for ${event.type} (${event.id})`,
        err,
      );
      return NextResponse.json({ error: "catalog_sync_failed" }, { status: 500 });
    }
  }

  await markCompleted(event.id);
  return NextResponse.json({ received: true });
}
