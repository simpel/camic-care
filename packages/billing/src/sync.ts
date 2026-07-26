import type Stripe from "stripe";
import { prisma } from "@repo/db";
import { getStripe } from "./stripe";

/**
 * Pulling Stripe subscription state into our local mirror.
 *
 * This is the one place that writes the `Subscription` table. Two callers
 * need it — the webhook (the normal path) and the post-checkout return page
 * (a webhook-independent recovery path) — and they must agree exactly, or
 * the recovery path becomes its own source of drift.
 */

export type SyncOutcome =
  | "synced"
  | "unattributable" // no profile owns this subscription
  | "superseded"; // event concerns a subscription this profile has replaced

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

/**
 * Write a Stripe subscription into the local mirror.
 *
 * Takes an already-fetched subscription so the caller controls the read (the
 * webhook re-fetches by id; the checkout return page expands it off the
 * session). Throws only on failures worth retrying — an unattributable or
 * superseded subscription is a normal, terminal outcome, not an error.
 */
export async function syncSubscriptionRecord(
  subscription: Stripe.Subscription,
): Promise<SyncOutcome> {
  const profileId = await resolveProfileId(subscription);
  if (!profileId) return "unattributable";

  // Guard against a *stale subject*. Re-fetching from the API protects
  // against stale payloads, but not against a late or redelivered event about
  // a subscription that has since been replaced. One row per profile means a
  // delayed event for a cancelled `sub_A` would otherwise overwrite the
  // active `sub_B` the customer resubscribed with, silently revoking access
  // they are paying for.
  const existing = await prisma.subscription.findUnique({ where: { profileId } });
  const incomingCreatedAt = new Date(subscription.created * 1000);
  if (
    existing &&
    existing.id !== subscription.id &&
    existing.stripeCreatedAt &&
    incomingCreatedAt <= existing.stripeCreatedAt
  ) {
    return "superseded";
  }

  const baseItem = pickBaseItem(subscription);
  const fields = {
    id: subscription.id,
    status: subscription.status,
    priceId: baseItem.price.id,
    currentPeriodStart: new Date(baseItem.current_period_start * 1000),
    currentPeriodEnd: new Date(baseItem.current_period_end * 1000),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    stripeCreatedAt: incomingCreatedAt,
  };

  await prisma.subscription.upsert({
    where: { profileId },
    create: { profileId, ...fields },
    update: fields,
  });

  return "synced";
}

/** Fetch a subscription by id and sync it. The webhook's path. */
export async function syncSubscriptionById(subscriptionId: string): Promise<SyncOutcome> {
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  return syncSubscriptionRecord(subscription);
}

/**
 * Sync from a completed Checkout Session — the recovery path used when the
 * customer lands back on /you/billing.
 *
 * Stripe's webhook is the primary mechanism and is usually faster than the
 * redirect, so this is normally a no-op that simply confirms what's already
 * there. It matters in the case that has no other recovery: the webhook was
 * dropped or is failing, and without this the customer sits looking at a Free
 * plan they've just paid for.
 *
 * `expectedProfileId` must come from the session, never the query string — a
 * session id in a URL is guessable enough that it should not be able to sync
 * somebody else's subscription.
 */
export async function reconcileCheckoutSession(
  checkoutSessionId: string,
  expectedProfileId: string,
): Promise<SyncOutcome | "not_ready" | "mismatch"> {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, {
    expand: ["subscription"],
  });

  if (session.client_reference_id && session.client_reference_id !== expectedProfileId) {
    return "mismatch";
  }

  const subscription = session.subscription;
  if (!subscription || typeof subscription === "string") return "not_ready";
  if (session.status !== "complete") return "not_ready";

  // Note the write itself is still keyed by the subscription's own
  // `profileId` metadata, not by the caller — so even a guessed session id
  // can only cause somebody else's subscription to be synced *correctly*,
  // never redirected onto the caller's profile.
  return syncSubscriptionRecord(subscription);
}
