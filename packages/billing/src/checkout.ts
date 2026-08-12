import type Stripe from "stripe";
import { getStripe } from "./stripe";

/**
 * Stripe-calling logic for the three backend endpoints described in
 * docs/plans/credits-billing-migration.md, "Backend endpoints" — signup
 * Checkout Session creation, direct tier switching for an existing
 * subscriber, and a scoped Customer Portal session.
 *
 * None of these write to our own tables. Checkout Session creation and tier
 * switching are both followed by an asynchronous webhook
 * (`checkout.session.completed` / `customer.subscription.updated`, handled
 * in `sync.ts`) that's the actual source of truth for `Subscription`/
 * `CreditTransaction` writes — see "Switch tier" in the plan for why the
 * switch-tier call deliberately does not write credits itself.
 */

// ---------------------------------------------------------------------------
// 1. Create Checkout Session (signup only)
// ---------------------------------------------------------------------------

export type CreateCheckoutSessionParams = {
  profileId: string;
  /** Reused if the profile already has a Stripe Customer (e.g.
   * re-subscribing after cancellation), so Stripe doesn't create a
   * duplicate Customer. */
  existingStripeCustomerId: string | null;
  /** Only used when `existingStripeCustomerId` is null — Stripe pre-fills
   * the Checkout page's email field and uses it to create the new Customer. */
  fallbackEmail: string;
  /** The Stripe Price id of the tier being signed up for. */
  priceId: string;
  successUrl: string;
  cancelUrl: string;
};

/**
 * `stripe.checkout.sessions.create` for a brand-new subscription. A Checkout
 * Session can only ever create a *new* subscription — an existing
 * subscriber switching tiers goes through `switchTier` below instead, never
 * this path (see "three endpoints, not two" in the plan).
 *
 * Attribution is real `metadata.profileId`, stamped on both the session and
 * (via `subscription_data.metadata`) the subscription Checkout creates —
 * `resolveProfileId`/`resolveCheckoutProfileId` in `sync.ts` read this
 * directly, replacing the Payment-Link-era `client_reference_id` scheme.
 */
export async function createCheckoutSession(
  params: CreateCheckoutSessionParams,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  return stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: params.priceId, quantity: 1 }],
    ...(params.existingStripeCustomerId
      ? { customer: params.existingStripeCustomerId }
      : { customer_email: params.fallbackEmail }),
    metadata: { profileId: params.profileId },
    subscription_data: { metadata: { profileId: params.profileId } },
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
  });
}

// ---------------------------------------------------------------------------
// 1b. Create a one-off top-up Checkout Session
// ---------------------------------------------------------------------------

export type CreateTopUpCheckoutSessionParams = {
  profileId: string;
  existingStripeCustomerId: string | null;
  fallbackEmail: string;
  /** The `CreditPack`'s Stripe Price id — a one-time price. */
  priceId: string;
  /** The `CreditPack.id` (our own row id, not the Stripe price id) —
   * stamped onto the session purely for `CreditPackPurchase.creditPackId`'s
   * denormalized audit trail, never re-looked-up on the grant path. */
  creditPackId: string;
  /** The pack's `credits`, stamped onto the session's own metadata (not
   * looked up again from `line_items` or the `CreditPack` table) so
   * `handleTopUpCheckoutSessionCompleted`/`reconcileTopUpCheckoutSession` can
   * grant credit straight off the event/session payload, no extra Stripe API
   * call or catalog lookup on that path. Same trust boundary as
   * `metadata.profileId` below — set once, by our own backend, at Checkout
   * creation. */
  credits: number;
  successUrl: string;
  cancelUrl: string;
};

/**
 * `stripe.checkout.sessions.create` in `mode: "payment"` — a one-off credit
 * top-up, never a subscription. Deliberately a separate function from
 * `createCheckoutSession` rather than a `mode` param threaded through it:
 * the two share almost nothing (`subscription_data` has no payment-mode
 * analogue), and keeping them apart means a subscription-only change can
 * never accidentally reach a top-up purchase.
 *
 * Stamps `metadata.profileId`/`metadata.creditPackId`/`metadata.credits` —
 * `resolveCheckoutProfileId` in `sync.ts` (subscription-agnostic, reused
 * as-is) reads the first; `topup.ts`'s webhook/return-page handlers read the
 * latter two directly off the session, with no `line_items` fetch needed.
 *
 * `customer_creation: "always"` is load-bearing, not tidiness. Stripe
 * defaults a `mode: "payment"` session to `if_required`, and a plain card
 * payment requires nothing — so the completed session comes back with
 * `customer: null`, `ensureBillingAccountFromCheckoutSession` (which needs a
 * customer id) silently no-ops, and a buyer with no `BillingAccount` row yet
 * has nowhere for `addMilliCreditsLocked` to write the credits they just
 * paid for. `BillingAccount.stripeCustomerId` is non-nullable, so the row
 * genuinely cannot be created without this. Subscription mode needs no
 * equivalent: it always creates a Customer.
 */
export async function createTopUpCheckoutSession(
  params: CreateTopUpCheckoutSessionParams,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  return stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: params.priceId, quantity: 1 }],
    ...(params.existingStripeCustomerId
      ? { customer: params.existingStripeCustomerId }
      : { customer_email: params.fallbackEmail, customer_creation: "always" }),
    metadata: {
      profileId: params.profileId,
      creditPackId: params.creditPackId,
      credits: String(params.credits),
    },
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
  });
}

// ---------------------------------------------------------------------------
// 2. Switch tier (existing subscriber)
// ---------------------------------------------------------------------------

export type SwitchTierParams = {
  subscriptionId: string;
  /** The subscription item id to replace the price on — omitting this on
   * `subscriptions.update` would *add* a second item rather than replacing
   * the price on the existing one. */
  currentItemId: string;
  /** Needed only for the downgrade branch, to reconstruct the current
   * phase's price on the schedule. */
  currentPriceId: string;
  newPriceId: string;
  direction: "upgrade" | "downgrade";
  /** The subscription's currently-attached `SubscriptionSchedule` id, if
   * any (`Stripe.Subscription.schedule`) — set when a previous downgrade
   * left this subscription scheduled. Stripe refuses to
   * `subscriptionSchedules.create({ from_subscription })` on a subscription
   * that already has one attached, so a second downgrade must instead
   * update the existing schedule, and an upgrade must release it before
   * changing the price immediately. */
  existingScheduleId?: string | null;
};

/**
 * Direct backend tier switch, no Stripe redirect.
 *
 * - **Upgrade**: `stripe.subscriptions.update` with `proration_behavior:
 *   "create_prorations"` — takes effect immediately, Stripe's default
 *   proration accepted as-is for the dollar amount charged (see "Tier
 *   upgrade/downgrade + proration" in the plan). If a downgrade was
 *   previously scheduled (`existingScheduleId`), that schedule is released
 *   first — Stripe won't let a scheduled subscription's price be updated
 *   directly, and an upgrade should win over a pending downgrade rather than
 *   queue behind it.
 * - **Downgrade**: scheduled for period end via a `SubscriptionSchedule`.
 *   The schedule's first (current) phase is replayed as-is through its
 *   existing `start_date`/`end_date`; a second, open-ended phase on the new
 *   (lower) price is appended. No proration and no immediate charge — it
 *   activates at the natural renewal, at which point it's just that cycle's
 *   renewal top-up landing on the lower tier. A second downgrade (changing
 *   the already-scheduled target tier again) updates that same schedule
 *   in place instead of creating a new one — Stripe rejects
 *   `from_subscription` once a schedule is already attached.
 *
 * Either branch returns the object the caller may want to log/inspect; it
 * does **not** write `creditMilliBalance` itself — see "Switch tier" in the plan
 * for why that's left entirely to the `customer.subscription.updated`
 * webhook (`handleSubscriptionUpdated` in `sync.ts`), the same single path a
 * Portal-initiated change or a redelivery also goes through.
 */
export async function switchTier(
  params: SwitchTierParams,
): Promise<Stripe.Subscription | Stripe.SubscriptionSchedule> {
  const stripe = getStripe();

  if (params.direction === "upgrade") {
    if (params.existingScheduleId) {
      await stripe.subscriptionSchedules.release(params.existingScheduleId);
    }
    return stripe.subscriptions.update(params.subscriptionId, {
      items: [{ id: params.currentItemId, price: params.newPriceId }],
      proration_behavior: "create_prorations",
    });
  }

  const schedule = params.existingScheduleId
    ? await stripe.subscriptionSchedules.retrieve(params.existingScheduleId)
    : await stripe.subscriptionSchedules.create({ from_subscription: params.subscriptionId });
  const currentPhase = schedule.phases[0];
  if (!currentPhase) {
    throw new Error(
      `Subscription schedule ${schedule.id} (from subscription ${params.subscriptionId}) was created with no phases`,
    );
  }

  return stripe.subscriptionSchedules.update(schedule.id, {
    phases: [
      {
        items: [{ price: params.currentPriceId, quantity: 1 }],
        start_date: currentPhase.start_date,
        end_date: currentPhase.end_date,
      },
      {
        items: [{ price: params.newPriceId, quantity: 1 }],
      },
    ],
  });
}

/**
 * `switchTier`, minus the caller having to separately retrieve the
 * subscription to work out `currentItemId`/`direction`/`existingScheduleId`
 * — used by the customer-facing `/api/billing/switch-tier` route.
 */
export async function switchSubscriptionTier(params: {
  subscriptionId: string;
  currentTierUnitAmountCents: number;
  newTier: { stripePriceId: string; unitAmountCents: number };
}): Promise<Stripe.Subscription | Stripe.SubscriptionSchedule> {
  const stripe = getStripe();
  const stripeSubscription = await stripe.subscriptions.retrieve(params.subscriptionId);
  const currentItem = stripeSubscription.items.data[0];
  if (!currentItem) {
    throw new Error(`Subscription ${params.subscriptionId} has no items`);
  }

  const direction =
    params.newTier.unitAmountCents > params.currentTierUnitAmountCents ? "upgrade" : "downgrade";
  const existingScheduleId =
    typeof stripeSubscription.schedule === "string"
      ? stripeSubscription.schedule
      : (stripeSubscription.schedule?.id ?? null);

  return switchTier({
    subscriptionId: params.subscriptionId,
    currentItemId: currentItem.id,
    currentPriceId: currentItem.price.id,
    newPriceId: params.newTier.stripePriceId,
    direction,
    existingScheduleId,
  });
}

// ---------------------------------------------------------------------------
// 3. Customer Portal session
// ---------------------------------------------------------------------------

/**
 * Marks the one Billing Portal Configuration this app creates for itself as
 * "the scoped one" — `getScopedPortalConfigurationId` looks for this rather
 * than assuming whichever configuration happens to be the account default,
 * since a Dashboard-configured default (if one exists) is out of this
 * package's control and could allow plan-switching.
 */
const PORTAL_CONFIGURATION_METADATA_KEY = "app_scope";
const PORTAL_CONFIGURATION_METADATA_VALUE = "credits-billing-cancel-only";

/** Memoised for the life of the process, same pattern as `getStripe()`'s
 * singleton — avoids a `configurations.list` round-trip on every Portal
 * session request once the configuration has been found or created once. */
let cachedPortalConfigurationId: string | null = null;

/** Test-only: drop the memoised configuration id. */
export function resetPortalConfigurationCache(): void {
  cachedPortalConfigurationId = null;
}

/**
 * Find-or-create the Billing Portal Configuration that scopes the Portal to
 * cancel + payment method + invoice history only, with plan-switching
 * disabled (endpoint #2, `switchTier`, already covers that with a nicer
 * in-app UI — see "Customer Portal session" in the plan).
 *
 * This is API-created rather than requiring a one-time Dashboard step,
 * because `billing_portal.configurations.create` is a real, idempotent-ish
 * (find-by-metadata-then-create) Stripe API call this package can make on
 * its own. The one thing that genuinely can't be done from code: Stripe
 * requires a Portal Configuration to have a `business_profile` (headline +
 * privacy policy + terms of service URLs) before Portal sessions can be
 * created against it *unless* the account already has one configured as its
 * account-level default (Dashboard → Settings → Billing → Customer portal).
 * If creation fails for that reason, this logs a clear, actionable error
 * and rethrows — callers fall back to an unscoped Portal session rather than
 * failing the whole request (see `createPortalSession`) — but plan-switching
 * will NOT be disabled until that one-time Dashboard step
 * (Settings → Billing → Customer portal → Business information) is done.
 */
async function getScopedPortalConfigurationId(): Promise<string> {
  if (cachedPortalConfigurationId) return cachedPortalConfigurationId;

  const stripe = getStripe();
  const existing = await stripe.billingPortal.configurations.list({ limit: 100 });
  const match = existing.data.find(
    (configuration) =>
      configuration.metadata?.[PORTAL_CONFIGURATION_METADATA_KEY] ===
      PORTAL_CONFIGURATION_METADATA_VALUE,
  );
  if (match) {
    cachedPortalConfigurationId = match.id;
    return match.id;
  }

  try {
    const created = await stripe.billingPortal.configurations.create({
      metadata: { [PORTAL_CONFIGURATION_METADATA_KEY]: PORTAL_CONFIGURATION_METADATA_VALUE },
      features: {
        customer_update: { enabled: false, allowed_updates: [] },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
        // The one setting this configuration exists to enforce: no
        // in-Portal plan switching, since `switchTier` covers it.
        subscription_update: { enabled: false },
      },
    });
    cachedPortalConfigurationId = created.id;
    return created.id;
  } catch (err) {
    console.error(
      "[billing-portal] failed to create the scoped Portal configuration — this account likely " +
        "has no business_profile set as its Portal default yet. Set one at " +
        "https://dashboard.stripe.com/settings/billing/portal (Business information), then retry. " +
        "Falling back to an unscoped Portal session for now (plan-switching will be available there " +
        "until this is fixed).",
      err,
    );
    throw err;
  }
}

export type CreatePortalSessionParams = {
  stripeCustomerId: string;
  returnUrl: string;
};

/**
 * `stripe.billingPortal.sessions.create`, scoped to the cancel + payment
 * method + invoice history configuration from `getScopedPortalConfigurationId`.
 * If that configuration can't be resolved (see its docstring — the one
 * Dashboard-only prerequisite), falls back to an unscoped session rather
 * than failing the request outright; the caller/logs make the gap visible.
 */
export async function createPortalSession(
  params: CreatePortalSessionParams,
): Promise<Stripe.BillingPortal.Session> {
  const stripe = getStripe();

  let configurationId: string | null = null;
  try {
    configurationId = await getScopedPortalConfigurationId();
  } catch {
    // Already logged in getScopedPortalConfigurationId.
  }

  return stripe.billingPortal.sessions.create({
    customer: params.stripeCustomerId,
    return_url: params.returnUrl,
    ...(configurationId ? { configuration: configurationId } : {}),
  });
}
