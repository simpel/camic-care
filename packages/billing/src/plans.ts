/**
 * Plan constants shared between the Stripe setup script, the webhook
 * handler, and entitlement checks. Keep these in sync with
 * `scripts/stripe-setup.ts`, which is the source of truth for what gets
 * created in Stripe.
 *
 * Exported as its own pure subpath (`@repo/billing/plans`) as well as via the
 * barrel: the pricing pages need these numbers for copy, and importing them
 * through the barrel would drag Prisma and the Stripe SDK into a client
 * bundle. Keep this file free of imports so that stays true.
 *
 * ## What the plan sells
 *
 * The allowance is denominated in **AI usage cost**, not in tokens: a
 * subscriber's monthly fee returns `INCLUDED_USAGE_SHARE` of itself as model
 * usage, priced at what the provider charges us (@repo/ai's `MODEL_PRICES`),
 * and the rest is the platform's margin. Usage burns that budget at the rate
 * of whichever model served the call.
 *
 * This replaced a flat 2,000,000-token allowance, which only worked while
 * every feature ran on one cheap model. A token isn't a unit of value: an
 * output token on a conversation-tier model lists at ~50x an input token on
 * the extraction tier, so "2M tokens" was worth 8 cents of usage on one model
 * and $7.44 on another — the same price to the customer, a 90x swing in what
 * it cost to serve, and margin that quietly inverted if a model was ever
 * repointed upward. Charging for the value delivered fixes both directions:
 * margin is a constant share whatever runs, and heavy users of cheap features
 * get far more of them.
 *
 * A cost-denominated allowance does mean the number of *messages* a fee buys
 * depends on the configured model, which is a real tradeoff — a pricier model
 * spends the same budget faster. That is the intended shape (it protects the
 * business from a model change instead of the model change protecting nobody),
 * but it makes `TIER_MODELS` a customer-facing decision, not just an
 * engineering one.
 */

/** Flat monthly base subscription price, in USD cents. */
export const BASE_PRICE_USD_CENTS = 900;

/**
 * Share of the base price returned to the subscriber as AI usage, measured at
 * provider cost. The remainder covers everything else the fee pays for
 * (hosting, Stripe fees, the product itself).
 *
 * This is the single margin dial. Raising it makes the plan more generous and
 * thins the margin; lowering it does the reverse. Everything downstream — the
 * included allowance, the overage rate, and the pricing copy — is derived
 * from it, so it can't drift out of sync with what's advertised.
 */
export const INCLUDED_USAGE_SHARE = 0.6;

/** Micro-USD (millionths of a dollar) per cent — the unit `LlmUsage.costMicroUsd`
 * is recorded in, and the unit the billing meter counts. Integers all the way
 * through: a chat turn costs a fraction of a cent, so anything coarser would
 * round every call to zero. */
const MICRO_USD_PER_CENT = 10_000;

/**
 * AI usage included per billing period, in micro-USD of provider cost —
 * 60% of $9.00 = $5.40. This is the number the app enforces and the number
 * Stripe's metered price makes free, so the two must agree exactly (see
 * `stripe-catalog.ts`, which asserts it).
 */
export const INCLUDED_USAGE_MICRO_USD = Math.round(
  BASE_PRICE_USD_CENTS * MICRO_USD_PER_CENT * INCLUDED_USAGE_SHARE,
);

/**
 * What a subscriber pays per micro-USD of usage beyond the allowance, in USD
 * cents — the same `INCLUDED_USAGE_SHARE` split as the included budget, so a
 * dollar buys 60 cents of usage whether it's the first dollar or the last.
 * Derived, not typed in, so overage can never quietly be sold below cost.
 *
 * Stripe's `unit_amount_decimal` accepts up to 12 decimal places, which is
 * what this needs (1 micro-USD of cost bills at ~0.000167 cents).
 */
export const OVERAGE_CENTS_PER_MICRO_USD = 1 / (MICRO_USD_PER_CENT * INCLUDED_USAGE_SHARE);

/** Human-readable overage rate: what one dollar of AI usage costs. Derived
 * from the share so marketing copy tracks the math. */
export const OVERAGE_USD_PER_USD_OF_USAGE = 1 / INCLUDED_USAGE_SHARE;

/**
 * Stripe Billing Meter `event_name` for reporting AI usage.
 *
 * Versioned deliberately: the previous meter (`therapy_usage_billing`)
 * counted raw tokens, and pointing cost values at it would sum two different
 * units into one aggregate mid-period — a wrong invoice, silently. A new
 * meter starts a clean series. The old one is left in place; see
 * TODO-STRIPE.md for the switchover.
 */
export const METER_EVENT_NAME = "therapy_usage_micro_usd";

/** Payload key the meter sums. Stripe's dashboard-created meters default
 * to `value`; keep this in sync with the meter's value_settings. */
export const METER_VALUE_KEY = "value";

/** Micro-USD as a short display string, e.g. 5_400_000 -> "$5.40". Mirrors
 * @repo/ai's `formatMicroUsd`, duplicated here because @repo/ai depends on
 * this package (the reverse import would be a cycle) and this is four lines. */
export function formatUsageUsd(microUsd: number): string {
  if (microUsd > 0 && microUsd < 10_000) return "<$0.01";
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}

function requireEnv(name: string, hint: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. ${hint} See packages/billing/scripts/stripe-setup.ts.`,
    );
  }
  return value;
}

/** Stripe Price ID for the flat monthly base subscription price. */
export function getBasePriceId(): string {
  return requireEnv(
    "STRIPE_PRICE_BASE",
    "Set it to the Stripe Price ID for the $9/month base subscription.",
  );
}

/** Stripe Price ID for the metered (graduated-tier) LLM token usage price. */
export function getMeteredPriceId(): string {
  return requireEnv(
    "STRIPE_PRICE_METERED",
    "Set it to the Stripe Price ID for the metered LLM-token usage price.",
  );
}
