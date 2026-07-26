#!/usr/bin/env -S tsx
/**
 * One-time (idempotent) setup for the With Insights paid tier's Stripe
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

const PRODUCT_NAME = "With Insights";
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

/**
 * Stable identifier stamped into product metadata. Matching on `name` meant
 * renaming the product in the dashboard made the next run create a duplicate;
 * metadata survives display-name changes.
 */
const PRODUCT_METADATA_KEY = "therapy_catalog";
const PRODUCT_METADATA_VALUE = "deep_analytics";

async function findOrCreateProduct(stripe: ReturnType<typeof getStripe>) {
  // `active: true` only — an archived product can't take new prices anyway.
  const existing = await stripe.products.list({ limit: 100, active: true });
  const found =
    existing.data.find(
      (product) => product.metadata?.[PRODUCT_METADATA_KEY] === PRODUCT_METADATA_VALUE,
    ) ??
    // Fall back to the name for products created before the metadata stamp
    // existed, and adopt them so we don't create a second one.
    existing.data.find((product) => product.name === PRODUCT_NAME);

  if (found) {
    console.log(`[product] using existing product ${found.id} (${found.name})`);
    if (found.metadata?.[PRODUCT_METADATA_KEY] !== PRODUCT_METADATA_VALUE) {
      await stripe.products.update(found.id, {
        metadata: { [PRODUCT_METADATA_KEY]: PRODUCT_METADATA_VALUE },
      });
      console.log(`[product] stamped ${found.id} with ${PRODUCT_METADATA_KEY} metadata`);
    }
    if (found.name !== PRODUCT_NAME) {
      await stripe.products.update(found.id, { name: PRODUCT_NAME });
      console.log(`[product] renamed ${found.id} from "${found.name}" to "${PRODUCT_NAME}"`);
    }
    return found;
  }

  const created = await stripe.products.create({
    name: PRODUCT_NAME,
    metadata: { [PRODUCT_METADATA_KEY]: PRODUCT_METADATA_VALUE },
  });
  console.log(`[product] created product ${created.id} (${PRODUCT_NAME})`);
  return created;
}

/**
 * Stripe prices are immutable, and these lookups short-circuit on the lookup
 * key. That means changing a constant in `plans.ts` and re-running this
 * script prints a cheerful "using existing price" while the app now enforces
 * a different allowance than the invoice does — customers billed for overage
 * the product told them was included.
 *
 * So: verify, don't assume. A mismatch is a hard failure with instructions,
 * because the fix (a new price + a migration of existing subscriptions) is a
 * decision, not something a setup script should make on its own.
 */
function assertMatches(label: string, actual: unknown, expected: unknown): void {
  if (String(actual) !== String(expected)) {
    throw new Error(
      `Existing Stripe price does not match the code.\n` +
        `  ${label}: Stripe has ${JSON.stringify(actual)}, code expects ${JSON.stringify(expected)}.\n` +
        `\n` +
        `Stripe prices are immutable, so this script cannot reconcile them. Either\n` +
        `revert the constant in packages/billing/src/plans.ts (or this script), or\n` +
        `deliberately roll a new price: change the *_LOOKUP_KEY here, re-run, then\n` +
        `migrate existing subscriptions onto the new price and update\n` +
        `STRIPE_PRICE_BASE / STRIPE_PRICE_METERED for every environment.`,
    );
  }
}

async function findOrCreateBasePrice(
  stripe: ReturnType<typeof getStripe>,
  productId: string,
) {
  const existing = await stripe.prices.list({ lookup_keys: [BASE_PRICE_LOOKUP_KEY], limit: 1 });
  const found = existing.data[0];
  if (found) {
    assertMatches("base price unit_amount", found.unit_amount, BASE_PRICE_USD_CENTS);
    assertMatches("base price currency", found.currency, "usd");
    assertMatches("base price interval", found.recurring?.interval, "month");
    console.log(`[price] using existing base price ${found.id} (${BASE_PRICE_LOOKUP_KEY})`);
    return found;
  }

  const created = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount: BASE_PRICE_USD_CENTS,
    lookup_key: BASE_PRICE_LOOKUP_KEY,
    nickname: `${PRODUCT_NAME} base ($9/mo)`,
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
    // Tiers aren't returned unless explicitly expanded, and they're the whole
    // point of the check below.
    expand: ["data.tiers"],
  });
  const found = existing.data[0];
  if (found) {
    // The free tier's `up_to` IS the included allowance. If it drifts from
    // INCLUDED_TOKENS_PER_PERIOD, the app and the invoice disagree about how
    // many tokens are free — the single worst way for this to fail, because
    // it only surfaces as an unexpected charge on a customer's bill.
    const tiers = found.tiers ?? [];
    assertMatches("metered price tier count", tiers.length, 2);
    assertMatches("metered price included allowance (tier 1 up_to)", tiers[0]?.up_to, INCLUDED_TOKENS_PER_PERIOD);
    assertMatches("metered price included rate (tier 1)", tiers[0]?.unit_amount_decimal, ZERO_UNIT_AMOUNT_DECIMAL);
    assertMatches("metered price overage rate (tier 2)", tiers[1]?.unit_amount_decimal, OVERAGE_UNIT_AMOUNT_DECIMAL);
    assertMatches("metered price meter", found.recurring?.meter, meterId);
    console.log(`[price] using existing metered price ${found.id} (${METERED_PRICE_LOOKUP_KEY})`);
    return found;
  }

  const created = await stripe.prices.create({
    product: productId,
    currency: "usd",
    lookup_key: METERED_PRICE_LOOKUP_KEY,
    nickname: `${PRODUCT_NAME} metered LLM tokens`,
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
