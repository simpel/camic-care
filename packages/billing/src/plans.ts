/**
 * Plan constants shared between the entitlements gate and pricing copy.
 *
 * Exported as its own pure subpath (`@repo/billing/plans`) as well as via the
 * barrel: the pricing pages need these numbers for copy, and importing them
 * through the barrel would drag Prisma and the Stripe SDK into a client
 * bundle. The only import this file carries is the generated price JSON
 * below — pure data, so it doesn't pull either of those in.
 *
 * ## What the plan sells
 *
 * "With Insights" is a flat $1.99/month subscription, sold through a
 * Stripe Payment Link (no backend-created Checkout Session, no Stripe usage
 * meter — see packages/billing/CLAUDE.md). There is no billed overage: the
 * included allowance below is an **internal, unbilled soft cap** on AI usage,
 * not a spend limit anyone is charged against. It exists so a single heavy
 * user's cost doesn't run away unnoticed (see `/admin/billing` and
 * `/admin/users/[userId]` for the operator view of that), not to protect the
 * subscriber's wallet — the plan price is always the plan price.
 *
 * The allowance is denominated in **AI usage cost**, not in tokens: a
 * subscriber's monthly fee returns `INCLUDED_USAGE_SHARE` of itself as model
 * usage, priced at what the provider charges us (@repo/ai's `MODEL_PRICES`).
 * Usage burns that budget at the rate of whichever model served the call. A
 * token isn't a unit of value: an output token on a conversation-tier model
 * lists at ~50x an input token on the extraction tier, so a flat token
 * allowance would buy wildly different amounts of real work depending on
 * which model served it.
 */

import generatedPrice from "./generated/price.json";

/**
 * Flat monthly subscription price, in USD cents.
 *
 * The actual number comes from Stripe, not a literal here — see
 * `scripts/fetch-price.mjs`, which runs at build time (turbo.json's
 * "fetch-price" task) and writes `generated/price.json` from
 * `STRIPE_PRICE_ID`. That file is committed with a fallback value so the
 * package still builds without Stripe creds; a real build overwrites it with
 * the live price. Don't hand-edit `generated/price.json` — change the price
 * in Stripe instead.
 */
export const BASE_PRICE_USD_CENTS = generatedPrice.unitAmountCents;

/**
 * Share of the plan price treated as the "included" AI usage budget, measured
 * at provider cost. Purely an internal soft-cap dial now — see the file
 * doc comment — not a billing split.
 */
export const INCLUDED_USAGE_SHARE = 0.6;

/** Micro-USD (millionths of a dollar) per cent — the unit `LlmUsage.costMicroUsd`
 * is recorded in. Integers all the way through: a chat turn costs a fraction
 * of a cent, so anything coarser would round every call to zero. */
const MICRO_USD_PER_CENT = 10_000;

/**
 * AI usage included per billing period, in micro-USD of provider cost — the
 * internal soft cap. Not enforced as a hard stop on its own (see
 * `entitlements.ts`'s `canUseLlm`); it's what the usage-alerts email and the
 * admin margin views compare actual spend against.
 */
export const INCLUDED_USAGE_MICRO_USD = Math.round(
  BASE_PRICE_USD_CENTS * MICRO_USD_PER_CENT * INCLUDED_USAGE_SHARE,
);

/**
 * Micro-USD of provider cost that **one credit** is worth — the global
 * conversion rate used to translate an `LlmUsage.costMicroUsd` write into a
 * `BillingAccount.creditsBalance` debit (see `entitlements.ts`'s
 * `creditsForCostMicroUsd`/`debitCredits`, and "Entitlements rewrite" in
 * docs/plans/credits-billing-migration.md).
 *
 * Deliberately **not** derived from what any tier charges per credit (see
 * the five-tier price table in the plan doc) — this is a cost-side constant,
 * not a pricing-side one, so provider cost and what a subscriber pays can
 * move independently.
 *
 * TODO(credits-billing-migration): placeholder. The plan doc doesn't specify
 * a concrete number — this needs a real figure from product/finance (a
 * target gross margin against the $1.99–$21.49 tier prices) before the
 * credits system gates any real traffic. Do not treat 5_000 as final.
 */
export const CREDIT_COST_MICRO_USD = 5_000;

/** USD cents as a plain price string, e.g. 199 -> "$1.99", 900 -> "$9". */
export function formatCents(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/**
 * Fraction of the included allowance at which the usage-alert email goes out
 * (see apps/web/app/api/cron/usage-alerts). Early enough to act on, rather
 * than a notice that arrives with the shutter already down.
 */
export const USAGE_ALERT_THRESHOLD = 0.8;

/** Micro-USD as a short display string, e.g. 5_400_000 -> "$5.40". Mirrors
 * @repo/ai's `formatMicroUsd`, duplicated here because @repo/ai depends on
 * this package (the reverse import would be a cycle) and this is four lines. */
export function formatUsageUsd(microUsd: number): string {
  if (microUsd > 0 && microUsd < 10_000) return "<$0.01";
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}
