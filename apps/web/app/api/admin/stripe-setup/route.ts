import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { INCLUDED_TOKENS_PER_PERIOD, METER_EVENT_NAME, getStripe } from "@repo/billing";

/**
 * TEMPORARY one-off admin endpoint: runs the same idempotent Stripe setup as
 * `packages/billing/scripts/stripe-setup.ts`, plus the webhook endpoint and
 * billing portal configuration that script doesn't create. Exists only
 * because this deployment's outbound network can reach api.stripe.com while
 * some operator environments can't (org egress policy). Delete this route
 * once the target Stripe account/mode is fully configured — nothing else in
 * the app calls it.
 *
 * Safe to hit more than once: every step looks up the existing object
 * before creating anything.
 */

const PRODUCT_NAME = "Deep Analytics";
const PRODUCT_DESCRIPTION =
  "Paid tier: LLM-powered session insights (themes, emotional trajectory, technique effectiveness, patterns), in-app chat, and weekly progress reports. Includes 2M LLM tokens per month.";
const BASE_PRICE_LOOKUP_KEY = "deep_analytics_base_monthly";
const METERED_PRICE_LOOKUP_KEY = "deep_analytics_metered_llm_tokens";
const BASE_PRICE_USD_CENTS = 900; // $9.00/month
const OVERAGE_UNIT_AMOUNT_DECIMAL = "0.0005"; // cents/token => $5.00/1M tokens
const ZERO_UNIT_AMOUNT_DECIMAL = "0";
// Matches METER_VALUE_KEY in packages/billing/src/plans.ts — not re-exported
// from the package's public entrypoint, so duplicated here.
const METER_VALUE_KEY = "value";

const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
];

function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

async function findOrCreateMeter(stripe: Stripe) {
  const existing = await stripe.billing.meters.list({ limit: 100 });
  const found = existing.data.find((meter) => meter.event_name === METER_EVENT_NAME);
  if (found) return { object: found, created: false };

  const created = await stripe.billing.meters.create({
    display_name: "LLM tokens",
    event_name: METER_EVENT_NAME,
    default_aggregation: { formula: "sum" },
    customer_mapping: { type: "by_id", event_payload_key: "stripe_customer_id" },
    value_settings: { event_payload_key: METER_VALUE_KEY },
  });
  return { object: created, created: true };
}

async function findOrCreateProduct(stripe: Stripe) {
  const existing = await stripe.products.list({ limit: 100, active: true });
  const found = existing.data.find((product) => product.name === PRODUCT_NAME);
  if (found) return { object: found, created: false };

  const created = await stripe.products.create({
    name: PRODUCT_NAME,
    description: PRODUCT_DESCRIPTION,
    metadata: { app: "therapy", plan: "deep-analytics" },
  });
  return { object: created, created: true };
}

async function findOrCreateBasePrice(stripe: Stripe, productId: string) {
  const existing = await stripe.prices.list({ lookup_keys: [BASE_PRICE_LOOKUP_KEY], limit: 1 });
  const found = existing.data[0];
  if (found) return { object: found, created: false };

  const created = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount: BASE_PRICE_USD_CENTS,
    lookup_key: BASE_PRICE_LOOKUP_KEY,
    nickname: "Deep Analytics base ($9/mo)",
    recurring: { interval: "month" },
    metadata: { app: "therapy", role: "base" },
  });
  return { object: created, created: true };
}

async function findOrCreateMeteredPrice(stripe: Stripe, productId: string, meterId: string) {
  const existing = await stripe.prices.list({
    lookup_keys: [METERED_PRICE_LOOKUP_KEY],
    limit: 1,
  });
  const found = existing.data[0];
  if (found) return { object: found, created: false };

  const created = await stripe.prices.create({
    product: productId,
    currency: "usd",
    lookup_key: METERED_PRICE_LOOKUP_KEY,
    nickname: "Deep Analytics metered LLM tokens",
    billing_scheme: "tiered",
    tiers_mode: "graduated",
    tiers: [
      { up_to: INCLUDED_TOKENS_PER_PERIOD, unit_amount_decimal: ZERO_UNIT_AMOUNT_DECIMAL },
      { up_to: "inf", unit_amount_decimal: OVERAGE_UNIT_AMOUNT_DECIMAL },
    ],
    recurring: { interval: "month", usage_type: "metered", meter: meterId },
  });
  return { object: created, created: true };
}

async function findOrCreateWebhookEndpoint(stripe: Stripe) {
  const url = `${appUrl()}/api/stripe/webhook`;
  const existing = await stripe.webhookEndpoints.list({ limit: 100 });
  const found = existing.data.find((endpoint) => endpoint.url === url);
  if (found) {
    // The signing secret is only ever returned at creation time — not
    // retrievable afterwards, so an already-existing endpoint means
    // STRIPE_WEBHOOK_SECRET should already be set from when it was made.
    return { object: found, created: false, secret: null as string | null };
  }

  const created = await stripe.webhookEndpoints.create({
    url,
    enabled_events: WEBHOOK_EVENTS,
    description: "Deep Analytics subscription sync",
  });
  return { object: created, created: true, secret: created.secret ?? null };
}

async function findOrCreatePortalConfiguration(stripe: Stripe) {
  const existing = await stripe.billingPortal.configurations.list({ limit: 100 });
  const found = existing.data.find((config) => config.active);
  if (found) return { object: found, created: false };

  const created = await stripe.billingPortal.configurations.create({
    business_profile: { headline: `${PRODUCT_NAME} subscription management` },
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true },
    },
  });
  return { object: created, created: true };
}

export async function POST(request: Request) {
  // Fail closed: an unset/empty STRIPE_SETUP_SECRET must never be treated
  // as "no auth required".
  const setupSecret = process.env.STRIPE_SETUP_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!setupSecret || authHeader !== `Bearer ${setupSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const stripe = getStripe();

  const meter = await findOrCreateMeter(stripe);
  const product = await findOrCreateProduct(stripe);
  const basePrice = await findOrCreateBasePrice(stripe, product.object.id);
  const meteredPrice = await findOrCreateMeteredPrice(stripe, product.object.id, meter.object.id);
  const webhook = await findOrCreateWebhookEndpoint(stripe);
  const portal = await findOrCreatePortalConfiguration(stripe);

  return NextResponse.json({
    meter: { id: meter.object.id, created: meter.created },
    product: { id: product.object.id, created: product.created },
    basePrice: { id: basePrice.object.id, created: basePrice.created },
    meteredPrice: { id: meteredPrice.object.id, created: meteredPrice.created },
    webhook: {
      id: webhook.object.id,
      url: webhook.object.url,
      created: webhook.created,
      // Only non-null on first creation — copy it now, it can't be fetched again.
      signingSecret: webhook.secret,
    },
    portalConfiguration: { id: portal.object.id, created: portal.created },
    envVarsToSet: {
      STRIPE_PRICE_BASE: basePrice.object.id,
      STRIPE_PRICE_METERED: meteredPrice.object.id,
      ...(webhook.secret ? { STRIPE_WEBHOOK_SECRET: webhook.secret } : {}),
    },
  });
}
