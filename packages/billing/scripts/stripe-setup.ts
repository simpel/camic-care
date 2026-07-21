#!/usr/bin/env -S tsx
/**
 * One-time (idempotent) setup for the Deep Analytics paid tier's Stripe
 * objects: a Billing Meter for LLM token usage, a Product, a flat monthly
 * base Price, and a metered Price with a graduated tier on top of the meter.
 *
 * Intended for Stripe account acct_1TvZX7B1XS1qfRE3. Run against TEST MODE
 * first (`STRIPE_SECRET_KEY=sk_test_...`) and verify the output before ever
 * pointing this at a live secret key.
 *
 * Usage:
 *   STRIPE_SECRET_KEY=sk_test_... pnpm --filter @repo/billing setup:stripe
 *
 * Safe to re-run: every step looks up the existing object by name/lookup_key/
 * event_name before creating anything, so re-running after a partial failure
 * (or just to confirm state) won't create duplicates.
 *
 * Margin math for the overage price:
 *   - Included: 2,000,000 tokens/period at no extra charge (see
 *     INCLUDED_TOKENS_PER_PERIOD in ../src/plans.ts), covered by the $9/mo
 *     base price.
 *   - Overage: $0.0005/token (unit_amount_decimal is in *cents*, so
 *     0.0005 cents/token = $5.00 per 1,000,000 tokens).
 *   - Our LLM cost reference (Anthropic per-MTok, blended input+output
 *     varies by feature): Haiku ~$1 input / $5 output per MTok, Sonnet ~$3
 *     input / $15 output per MTok. At $5/MTok overage we're pricing above
 *     Haiku's blended cost and comfortably profitable on Haiku-class usage;
 *     Sonnet-heavy usage is priced closer to cost and relies on the base
 *     subscription + included-token margin to stay net positive. Revisit if
 *     the feature's model mix shifts toward Sonnet/Opus.
 */
import { getStripe } from "../src/stripe";
import { INCLUDED_TOKENS_PER_PERIOD, METER_EVENT_NAME, METER_VALUE_KEY } from "../src/plans";

const PRODUCT_NAME = "Deep Analytics";
const BASE_PRICE_LOOKUP_KEY = "deep_analytics_base_monthly";
const METERED_PRICE_LOOKUP_KEY = "deep_analytics_metered_llm_tokens";
const BASE_PRICE_USD_CENTS = 900; // $9.00/month
const OVERAGE_UNIT_AMOUNT_DECIMAL = "0.0005"; // cents/token => $5.00/1M tokens
const ZERO_UNIT_AMOUNT_DECIMAL = "0";

async function findOrCreateMeter(stripe: ReturnType<typeof getStripe>) {
  const existing = await stripe.billing.meters.list({ limit: 100 });
  const found = existing.data.find((meter) => meter.event_name === METER_EVENT_NAME);
  if (found) {
    console.log(`[meter] using existing meter ${found.id} (${METER_EVENT_NAME})`);
    return found;
  }

  const created = await stripe.billing.meters.create({
    display_name: "LLM tokens",
    event_name: METER_EVENT_NAME,
    default_aggregation: { formula: "sum" },
    customer_mapping: {
      type: "by_id",
      event_payload_key: "stripe_customer_id",
    },
    value_settings: {
      event_payload_key: METER_VALUE_KEY,
    },
  });
  console.log(`[meter] created meter ${created.id} (${METER_EVENT_NAME})`);
  return created;
}

async function findOrCreateProduct(stripe: ReturnType<typeof getStripe>) {
  const existing = await stripe.products.list({ limit: 100, active: true });
  const found = existing.data.find((product) => product.name === PRODUCT_NAME);
  if (found) {
    console.log(`[product] using existing product ${found.id} (${PRODUCT_NAME})`);
    return found;
  }

  const created = await stripe.products.create({ name: PRODUCT_NAME });
  console.log(`[product] created product ${created.id} (${PRODUCT_NAME})`);
  return created;
}

async function findOrCreateBasePrice(
  stripe: ReturnType<typeof getStripe>,
  productId: string,
) {
  const existing = await stripe.prices.list({ lookup_keys: [BASE_PRICE_LOOKUP_KEY], limit: 1 });
  const found = existing.data[0];
  if (found) {
    console.log(`[price] using existing base price ${found.id} (${BASE_PRICE_LOOKUP_KEY})`);
    return found;
  }

  const created = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount: BASE_PRICE_USD_CENTS,
    lookup_key: BASE_PRICE_LOOKUP_KEY,
    nickname: "Deep Analytics base ($9/mo)",
    recurring: { interval: "month" },
  });
  console.log(`[price] created base price ${created.id} (${BASE_PRICE_LOOKUP_KEY})`);
  return created;
}

async function findOrCreateMeteredPrice(
  stripe: ReturnType<typeof getStripe>,
  productId: string,
  meterId: string,
) {
  const existing = await stripe.prices.list({
    lookup_keys: [METERED_PRICE_LOOKUP_KEY],
    limit: 1,
  });
  const found = existing.data[0];
  if (found) {
    console.log(`[price] using existing metered price ${found.id} (${METERED_PRICE_LOOKUP_KEY})`);
    return found;
  }

  const created = await stripe.prices.create({
    product: productId,
    currency: "usd",
    lookup_key: METERED_PRICE_LOOKUP_KEY,
    nickname: "Deep Analytics metered LLM tokens",
    billing_scheme: "tiered",
    tiers_mode: "graduated",
    tiers: [
      // First INCLUDED_TOKENS_PER_PERIOD tokens are free (bundled into the
      // base price); every token after that is billed at the overage rate.
      { up_to: INCLUDED_TOKENS_PER_PERIOD, unit_amount_decimal: ZERO_UNIT_AMOUNT_DECIMAL },
      { up_to: "inf", unit_amount_decimal: OVERAGE_UNIT_AMOUNT_DECIMAL },
    ],
    recurring: {
      interval: "month",
      usage_type: "metered",
      meter: meterId,
    },
  });
  console.log(`[price] created metered price ${created.id} (${METERED_PRICE_LOOKUP_KEY})`);
  return created;
}

async function main() {
  const stripe = getStripe();

  const meter = await findOrCreateMeter(stripe);
  const product = await findOrCreateProduct(stripe);
  const basePrice = await findOrCreateBasePrice(stripe, product.id);
  const meteredPrice = await findOrCreateMeteredPrice(stripe, product.id, meter.id);

  console.log("\nSet these in your environment (.env / Vercel project settings):\n");
  console.log(`STRIPE_PRICE_BASE=${basePrice.id}`);
  console.log(`STRIPE_PRICE_METERED=${meteredPrice.id}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
