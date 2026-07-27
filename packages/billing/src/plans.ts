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
 * ## Extra usage: off by default, and capped by the subscriber
 *
 * Beyond the included allowance nothing happens unless the subscriber has
 * turned extra usage on *and* chosen a limit for it. Both, deliberately:
 *
 * - **Off by default** (`BillingAccount.overageOptIn` is false), so the plan
 *   price is the price. Someone who never touches the setting cannot be
 *   charged more than `BASE_PRICE_USD_CENTS`, ever — the allowance simply runs
 *   out and AI features pause until the period resets.
 * - **A limit is part of turning it on**, not a separate setting to discover.
 *   Metered billing with no ceiling means opting into an unbounded charge: one
 *   heavy week on a $9 consumer subscription could invoice several times the
 *   plan price. With a chosen limit, the worst case is a number the subscriber
 *   picked and can be shown up front, and runaway usage degrades into features
 *   pausing early rather than a bill to dispute.
 *
 * Enforced app-side in `getEntitlements`, the same place `overageOptIn` is —
 * Stripe's graduated price has no concept of a maximum, so nothing in the
 * catalog can express this.
 */
export const OVERAGE_CAP_CHOICES_CENTS = [500, 1_000, 2_000] as const;

/** Pre-selected when someone opens the control — the middle option, so the
 * default is neither the stingiest nor the most expensive choice. */
export const DEFAULT_OVERAGE_CAP_CENTS = 1_000;

/** The most extra spend anyone may authorize in one period. This is a product
 * ceiling, not just the largest button: a value outside
 * `OVERAGE_CAP_CHOICES_CENTS` is rejected server-side. */
export const MAX_OVERAGE_CAP_CENTS = Math.max(...OVERAGE_CAP_CHOICES_CENTS);

export function isValidOverageCapCents(cents: unknown): cents is number {
  return (
    typeof cents === "number" &&
    Number.isInteger(cents) &&
    (OVERAGE_CAP_CHOICES_CENTS as readonly number[]).includes(cents)
  );
}

/**
 * Hard stop on AI usage for a period, in micro-USD: the included allowance
 * plus whatever the subscriber's chosen limit buys at the overage rate.
 * Reaching it pauses model calls even with extra usage on.
 *
 * Derived from the same share as everything else, so "the most I'll be
 * charged" and "the point the app stops spending" can never disagree.
 */
export function usageCapMicroUsd(overageCapCents: number): number {
  return (
    INCLUDED_USAGE_MICRO_USD +
    Math.round(overageCapCents * MICRO_USD_PER_CENT * INCLUDED_USAGE_SHARE)
  );
}

/** The most a period can cost, given a chosen extra-usage limit: base fee plus
 * that limit. The number to put in front of someone before they confirm. */
export function maxPeriodChargeCents(overageCapCents: number): number {
  return BASE_PRICE_USD_CENTS + overageCapCents;
}

/** USD cents as a plain price string, e.g. 900 -> "$9", 1_050 -> "$10.50". */
export function formatCents(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/**
 * Fraction of a limit at which the warning email goes out (see
 * apps/web/app/api/cron/usage-alerts). Early enough to act on — turning extra
 * usage on, raising the limit, or easing off — rather than a notice that
 * arrives with the shutter already down.
 */
export const USAGE_ALERT_THRESHOLD = 0.8;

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
