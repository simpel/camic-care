import type Stripe from "stripe";
import { Prisma, prisma } from "@repo/db";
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

/**
 * Pages that render `CheckoutButton` — the only paths a Payment Link checkout
 * is allowed to return to. `parseClientReferenceId` falls back to
 * `DEFAULT_RETURN_PATH` for anything else, so a malformed/tampered
 * `client_reference_id` can only ever redirect the browser somewhere already
 * inside the app, never off-site.
 */
export const CHECKOUT_RETURN_PATHS = ["/pricing", "/you/billing"] as const;
export type CheckoutReturnPath = (typeof CHECKOUT_RETURN_PATHS)[number];
const DEFAULT_RETURN_PATH: CheckoutReturnPath = "/you/billing";

/**
 * Packs the profile id and the page the checkout was started from into the
 * one opaque string Stripe's Payment Link carries through as
 * `client_reference_id` (see `apps/web/lib/checkout-url.ts`) — a Payment Link
 * has no per-checkout custom fields, so this is the only channel back. `::`
 * is safe as a delimiter: profile ids are cuids (alphanumeric only).
 */
export function encodeClientReferenceId(profileId: string, returnPath: CheckoutReturnPath): string {
  return `${profileId}::${returnPath}`;
}

function parseClientReferenceId(raw: string | null | undefined): {
  profileId: string | null;
  returnPath: CheckoutReturnPath;
} {
  if (!raw) return { profileId: null, returnPath: DEFAULT_RETURN_PATH };
  const [profileId, returnPath] = raw.split("::");
  const safeReturnPath = (CHECKOUT_RETURN_PATHS as readonly string[]).includes(returnPath ?? "")
    ? (returnPath as CheckoutReturnPath)
    : DEFAULT_RETURN_PATH;
  return { profileId: profileId || null, returnPath: safeReturnPath };
}

/** The subscription's plan item — carries the price + billing period. Only
 * ever one item now (a Payment Link sells a single flat price, no metered
 * add-on), but takes the first defensively rather than assuming length 1. */
function pickBaseItem(subscription: Stripe.Subscription): Stripe.SubscriptionItem {
  return subscription.items.data[0]!;
}

/**
 * Ensure a `BillingAccount` row exists for the profile that completed a
 * Payment Link checkout, keyed off `client_reference_id`.
 *
 * A Payment Link checkout is the backend's *first* contact with this
 * customer — there's no more server-created Checkout Session (and its
 * `findOrCreateBillingAccount` step) to have created this row already.
 * `client_reference_id`/`prefilled_email` are appended as query params on the
 * outbound Payment Link URL (see checkout-button.tsx) and Stripe carries them
 * onto the resulting Checkout Session, which is what this reads.
 *
 * A session with no `client_reference_id` (e.g. the bare Payment Link opened
 * outside the app) is logged and left alone — `resolveProfileId`'s customer-id
 * fallback then has nothing to find, and the subscription sync reports
 * "unattributable", the same terminal outcome as today.
 */
export async function ensureBillingAccountFromCheckoutSession(
  session: Stripe.Checkout.Session,
): Promise<void> {
  const { profileId } = parseClientReferenceId(session.client_reference_id);
  const customerId =
    typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null);
  if (!profileId || !customerId) {
    console.error(
      `[stripe] checkout.session.completed with no client_reference_id/customer (session ${session.id})`,
    );
    return;
  }

  try {
    await prisma.billingAccount.upsert({
      where: { profileId },
      create: { profileId, stripeCustomerId: customerId },
      update: { stripeCustomerId: customerId },
    });
  } catch (err) {
    // Lost a race with a concurrent webhook delivery for the same session —
    // the other request already wrote the row, so there's nothing left to do.
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) {
      throw err;
    }
  }
}

async function resolveProfileId(subscription: Stripe.Subscription): Promise<string | null> {
  // A Payment Link can't stamp subscription metadata the way a
  // backend-created Checkout Session used to, so this branch only ever
  // matches a subscription created before the Payment Link migration.
  const metadataProfileId = subscription.metadata.profileId;
  if (metadataProfileId) return metadataProfileId;

  // The normal path now: look up by the Stripe customer, which
  // `ensureBillingAccountFromCheckoutSession` has already attached to a
  // `BillingAccount` by the time this runs.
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

export type ReconcileResult = {
  outcome: SyncOutcome | "not_ready" | "mismatch";
  /** Where the checkout was started from — `/checkout/return` (the Payment
   * Link's fixed redirect target) sends the browser on here, since Stripe has
   * no per-checkout custom redirect URL of its own. Always one of
   * `CHECKOUT_RETURN_PATHS`, regardless of outcome. */
  returnPath: CheckoutReturnPath;
};

/**
 * Sync from a completed Checkout Session — the recovery path used by
 * `/checkout/return` (and, as a fallback, `/you/billing?checkout=success`).
 *
 * Stripe's webhook is the primary mechanism and is usually faster than the
 * redirect, so this is normally a no-op that simply confirms what's already
 * there. It matters in the case that has no other recovery: the webhook was
 * dropped or is failing, and without this the customer sits looking at a Free
 * plan they've just paid for.
 *
 * `expectedProfileId` must come from the caller's own session, never the
 * query string — a session id in a URL is guessable enough that it should
 * not be able to sync somebody else's subscription.
 */
export async function reconcileCheckoutSession(
  checkoutSessionId: string,
  expectedProfileId: string,
): Promise<ReconcileResult> {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, {
    expand: ["subscription"],
  });
  const { profileId, returnPath } = parseClientReferenceId(session.client_reference_id);

  if (profileId && profileId !== expectedProfileId) {
    return { outcome: "mismatch", returnPath: DEFAULT_RETURN_PATH };
  }

  // No prior backend-created Checkout Session means no BillingAccount exists
  // yet for a first-time subscriber landing on the return page ahead of the
  // webhook — ensure it before syncing the subscription below.
  await ensureBillingAccountFromCheckoutSession(session);

  const subscription = session.subscription;
  if (!subscription || typeof subscription === "string") return { outcome: "not_ready", returnPath };
  if (session.status !== "complete") return { outcome: "not_ready", returnPath };

  // Note the write itself is still keyed by the subscription's own
  // `profileId` metadata, not by the caller — so even a guessed session id
  // can only cause somebody else's subscription to be synced *correctly*,
  // never redirected onto the caller's profile.
  const outcome = await syncSubscriptionRecord(subscription);
  return { outcome, returnPath };
}
