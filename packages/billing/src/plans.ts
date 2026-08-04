/**
 * Plan constants shared between the entitlements gate and pricing copy.
 *
 * Exported as its own pure subpath (`@repo/billing/plans`) as well as via the
 * barrel: the pricing pages need these numbers for copy, and importing them
 * through the barrel would drag Prisma and the Stripe SDK into a client
 * bundle. This file carries no imports, so it doesn't pull either of those
 * in — the actual plan price is DB-backed (`catalog-sync.ts`'s
 * `getBasePriceUsdCents`, webhook-synced from Stripe's `PriceTier` catalog),
 * not a constant, so callers that need it go through the barrel instead.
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
 * admin margin views compare actual spend against. Takes the plan price
 * (cents) as a param rather than a module-level constant, since the price
 * itself is now a DB read (`getBasePriceUsdCents`) — see the file doc
 * comment.
 */
export function includedUsageMicroUsd(basePriceUsdCents: number): number {
  return Math.round(basePriceUsdCents * MICRO_USD_PER_CENT * INCLUDED_USAGE_SHARE);
}

/**
 * Micro-USD of provider cost that **one credit** is worth — the global
 * conversion rate used to translate an `LlmUsage.costMicroUsd` write into a
 * `BillingAccount.creditMilliBalance` debit (see `entitlements.ts`'s
 * `milliCreditsForCostMicroUsd`/`debitCredits`, and "Entitlements rewrite" in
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

/**
 * Millicredits per credit — the internal precision `BillingAccount
 * .creditMilliBalance`, `CreditTransaction.milliAmount`/`milliBalanceAfter`,
 * and `CreditHold.milliCredits` are all stored in (Phase 3,
 * docs/plans/credit-metering-hardening.md).
 *
 * Exists because `CREDIT_COST_MICRO_USD`'s $0.005 quantum made a whole-credit
 * `Math.ceil()` the de facto price on cheap calls — a 147 micro-USD
 * extraction call rounded up to a full credit, a ~34x markup invisible to
 * anyone (see "P4 — The credit quantum is too coarse for `ceil`" in the plan
 * doc). At millicredit granularity that same call rounds to 30 millicredits
 * before the floor below applies, ~1.02x instead of ~34x.
 *
 * The credit itself is deliberately unchanged — it's the user-facing number
 * sourced from Stripe `price.metadata.credits`, and re-denominating it would
 * mean re-tagging every Price and rewriting all pricing copy. This constant
 * is purely internal: every display path (`/profile/billing`,
 * `/admin/users/[userId]`, the dev credits route, usage-alert emails, MCP)
 * must divide a raw millicredit number by this before showing it to a user.
 */
export const CREDIT_SUBUNITS = 1_000;

/**
 * Floor on what a single priced call can be charged, in millicredits — one
 * whole credit, deliberately equal to the pre-Phase-3 minimum charge.
 *
 * Finer rounding *alone* would hand back the whole-credit `ceil()`'s markup
 * on every call costing a fraction of a credit, and that markup is real
 * revenue today (see docs/plans/credit-rounding-analysis.md — the measured
 * data showed a *revenue-positive* delta from adding this floor, driven
 * entirely by small calls). Rather than let that markup quietly vanish as a
 * side effect of finer precision, it becomes this one named, documented dial:
 * for every call costing <= 1 credit, `max(MIN_CHARGE_MILLICREDITS, ...)`
 * charges exactly `CREDIT_SUBUNITS` millicredits, i.e. exactly what it always
 * charged, so day-one revenue on that (large) population is unchanged by
 * construction. Someone can lower it deliberately later; it should never
 * drift down as an accident of the quantum.
 *
 * Deliberately **not** applied to a `cost === 0` call — see
 * `milliCreditsForCostMicroUsd`'s doc comment in `entitlements.ts` for why
 * that carve-out has to come before this floor, not after it.
 */
export const MIN_CHARGE_MILLICREDITS = 1_000;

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
