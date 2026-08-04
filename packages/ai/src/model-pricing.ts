import { getCachedRate } from "./model-rate-cache";

/**
 * What each model costs, so a token can be counted as what it actually is.
 *
 * **Source of truth, in resolution order (Phase 6,
 * docs/plans/credit-metering-hardening.md):**
 * 1. `ModelRate` (DB, via `model-rate-cache.ts`) — written by the
 *    reconciliation cron (`packages/ai/src/reconciliation.ts`) from real AI
 *    Gateway spend. Authoritative once it exists for a model.
 * 2. `MODEL_PRICES` below — a **cold-start seed**, not "the table". It's
 *    what a model is priced at until the reconciliation cron has observed
 *    enough traffic to calibrate it, and what a never-recalibrated model
 *    (light or no traffic) stays at indefinitely.
 * 3. `FALLBACK_PRICE` — no seed and no observed rate at all.
 *
 * This inversion is deliberate and worth stating plainly: `MODEL_PRICES` is
 * **not** an override layer sitting on top of observed rates, the way it
 * might read if `ModelRate` had been added as "cache invalidation for the
 * code table" instead. It's the reverse — the code table is the bootstrap
 * default, demoted once a real rate exists. See that file for why (a spend
 * report gives an exact number; a hand-entered list price is a guess that
 * goes stale the moment a provider changes it).
 *
 * This is a config object, not env vars, for two reasons: a price has three
 * numbers to it (input, cached input, output) rather than one, and the whole
 * point is to be able to compare *any* model that shows up in `LlmUsage.model`
 * — including one an `AI_MODEL_*` override pointed at last month — against
 * whatever is configured today. Env vars choose the model (see models.ts);
 * this file knows what that choice costs.
 *
 * Why bother: raw token counts are not comparable across models. An output
 * token on `anthropic/claude-sonnet-4.5` lists at ~430x an input token on
 * `amazon/nova-micro`, and output runs 4-8x input on the same model. The
 * `LlmUsage` row therefore stores a modeled cost alongside its token counts,
 * and every downstream reader (the admin cost panel, any margin question)
 * sums that stored number instead of re-deriving it — so a price change here
 * never silently rewrites what history cost.
 *
 * IMPORTANT, on trusting these numbers: they are published list prices as of
 * mid-2026, entered by hand. Provider prices change, gateway pricing can
 * differ from a provider's own page, and the gateway catalogue already
 * contains models newer than this table. So:
 * - Re-check the provider's pricing page before making a margin decision or
 *   changing a plan's included allowance on the strength of these — or, for
 *   a model the reconciliation cron already has a read on, check `ModelRate`
 *   instead of guessing from here.
 * - A model that isn't listed here **and** has no `ModelRate` row is charged
 *   at `FALLBACK_PRICE`, which is deliberately expensive. Since the plan's
 *   allowance is denominated in cost (see @repo/billing's plans.ts), a null
 *   or zero cost would make an unpriced model *free to use* — an uncapped
 *   hole in the gate. Falling back pessimistic instead means the only
 *   consequence of a missing entry is that someone is charged too much usage
 *   for it, which the row flags
 *   (`costEstimated`) and the admin panel surfaces.
 */

/**
 * List price in USD per one million tokens.
 *
 * `cachedInput` is the discounted rate for prompt-cache *reads* (OpenAI and
 * Anthropic both bill these at a fraction of the normal input rate, which
 * matters here because the chat system prompt is large and identical on every
 * turn). Omitted where the discount isn't confirmed — the cost then uses the
 * full input rate, which overstates rather than understates.
 *
 * Cache *writes* are not modeled: nothing in this repo requests explicit
 * caching, so the write count is zero, and OpenAI's automatic caching doesn't
 * charge for them. If Anthropic-style explicit caching is ever turned on, its
 * write tokens (billed above the input rate) would land in this model as plain
 * input and understate the cost slightly — add a `cacheWrite` rate then.
 *
 * Reasoning tokens aren't a separate line: providers bill them as output, and
 * the AI SDK already counts them inside `outputTokens` (they're also recorded
 * separately on the usage row, purely so a reasoning-heavy model is
 * diagnosable rather than just expensive).
 */
export type ModelPrice = {
  /** USD per 1M input (prompt) tokens. */
  input: number;
  /** USD per 1M cached input tokens, when the provider discounts them. */
  cachedInput?: number;
  /** USD per 1M output tokens, reasoning tokens included. */
  output: number;
  /**
   * Pricing-side lever, deliberately kept apart from the three rates above
   * it: `input`/`cachedInput`/`output` describe what a model *costs us*,
   * `margin` describes what we choose to *charge for it*. Multiplies the
   * modeled cost when it's converted to a credit debit (`chargeableMicroUsd`
   * below) — never the cost itself. `LlmUsage.costMicroUsd` is computed by
   * `usageCost` alone and must stay margin-free, or `/admin/billing` and
   * `/admin/users/[userId]` would be comparing a marked-up number against
   * itself and reporting zero margin everywhere.
   *
   * Optional, defaulting to `1.0` — "charge exactly what it cost" — via
   * `chargeableMicroUsd`'s `?? 1.0` fallback, not written on every entry
   * below. Today every model is at that default: margin currently comes
   * entirely from the tier catalog (~3.6-4.0x cost, see
   * docs/plans/credit-metering-hardening.md), applied uniformly regardless
   * of which model served a call. That uniformity is an accident of the
   * credit peg being a single global constant (`CREDIT_COST_MICRO_USD`), not
   * a decision — this field exists so unevenness can become a decision
   * instead: e.g. nova-micro extraction is cheap enough that its whole-credit
   * rounding already overcharges it by tens of times (see the plan doc's P4),
   * so there's little reason to also stack a margin multiplier on top of that
   * accident, while an expensive conversation-tier call rounds close to
   * break-even and could reasonably carry more. Setting a real, differentiated
   * value per model is a product/finance call, not an engineering one — do not
   * set one without that sign-off.
   */
  margin?: number;
};

/**
 * Keyed by the same `"provider/model"` string that goes to the AI Gateway and
 * gets stored on `LlmUsage.model`, so a row and its price line up exactly.
 */
export const MODEL_PRICES: Record<string, ModelPrice> = {
  // Amazon — the extraction tier's default. Cheapest text models in the
  // catalogue by a wide margin; no published cache-read discount.
  "amazon/nova-micro": { input: 0.035, output: 0.14 },
  "amazon/nova-lite": { input: 0.06, output: 0.24 },

  // OpenAI — cache reads are 10% of the input rate across the GPT-5 family.
  "openai/gpt-5-nano": { input: 0.05, cachedInput: 0.005, output: 0.4 },
  "openai/gpt-5-mini": { input: 0.25, cachedInput: 0.025, output: 2.0 },
  "openai/gpt-5": { input: 1.25, cachedInput: 0.125, output: 10.0 },
  "openai/gpt-4.1-nano": { input: 0.1, cachedInput: 0.025, output: 0.4 },
  "openai/gpt-4.1-mini": { input: 0.4, cachedInput: 0.1, output: 1.6 },

  // Anthropic — cache *reads* are 10% of input (cache writes cost more than
  // input, and aren't modeled here; they only apply with explicit caching).
  "anthropic/claude-haiku-4.5": { input: 1.0, cachedInput: 0.1, output: 5.0 },
  "anthropic/claude-sonnet-4.5": { input: 3.0, cachedInput: 0.3, output: 15.0 },

  // Google — context-cache pricing is structured differently (storage is
  // billed by the hour), so no cachedInput here.
  "google/gemini-2.5-flash-lite": { input: 0.1, output: 0.4 },
  "google/gemini-2.5-flash": { input: 0.3, output: 2.5 },
};

/**
 * Rate applied to a model with no entry above: roughly Sonnet-class, i.e. at
 * or above anything in the catalogue this app would plausibly be pointed at.
 *
 * Being wrong in this direction is recoverable — a user is charged more usage
 * than the call really cost, visibly, and adding the real rates fixes it. The
 * other direction (assume cheap, or assume free) silently gives away
 * unmetered model access, which is the failure this constant exists to
 * prevent.
 *
 * No `margin` set here, deliberately: an unpriced model is already charged
 * pessimistically via the inflated `input`/`output` rates above, which is the
 * intended lever for "unknown model" risk. Stacking a margin multiplier on
 * top would conflate two different jobs — one dial for "we don't trust this
 * number" and a separate one for "we want more margin on this model" — and
 * the fallback path should stay a single, easily-reasoned-about number. It
 * inherits `chargeableMicroUsd`'s default of `1.0` like everything else.
 */
export const FALLBACK_PRICE: ModelPrice = { input: 3.0, output: 15.0 };

/** Token counts for one completed call, as reported by the provider. */
export type UsageTokens = {
  inputTokens: number;
  outputTokens: number;
  /** Subset of `inputTokens` served from the provider's prompt cache. */
  cachedInputTokens?: number;
};

/** Models already warned about, so an unpriced model logs once per process
 * instead of on every call. */
const warnedModels = new Set<string>();

/**
 * Resolves a model's cost-side rate through the order documented at the top
 * of this file: an observed `ModelRate` (DB, via the in-process cache in
 * `model-rate-cache.ts` — never a blocking read, see that file), else the
 * `MODEL_PRICES` seed, else `FALLBACK_PRICE`. `margin` is deliberately never
 * read from here — it's a pricing-side lever that only ever comes from
 * `MODEL_PRICES` (see `ModelPrice.margin`'s doc comment and
 * `chargeableMicroUsd` below), so an observed rate can never accidentally
 * carry one.
 */
function resolveRate(model: string): { input: number; cachedInput?: number; output: number; estimated: boolean } {
  const observed = getCachedRate(model);
  if (observed) return { ...observed, estimated: false };

  const seed = MODEL_PRICES[model];
  if (seed) return { input: seed.input, cachedInput: seed.cachedInput, output: seed.output, estimated: false };

  return { input: FALLBACK_PRICE.input, cachedInput: FALLBACK_PRICE.cachedInput, output: FALLBACK_PRICE.output, estimated: true };
}

/**
 * Whether a model has *some* rate more specific than `FALLBACK_PRICE` — an
 * observed `ModelRate` or a `MODEL_PRICES` seed, either counts. Note this can
 * only see the seed table synchronously; an observed rate that exists in the
 * DB but hasn't reached this process's cache yet reads as unpriced here even
 * though `usageCost` would find it (the cache read happens through the same
 * `resolveRate` path either way, this just can't `await` it) — a narrow,
 * intentional gap rather than a bug, since this is a display/UI helper, not
 * anything the debit path depends on.
 */
export function isPricedModel(model: string): boolean {
  return getCachedRate(model) !== undefined || model in MODEL_PRICES;
}

/** What one call cost, and whether that number is real or a fallback. */
export type UsageCost = {
  /** Cost in **micro-USD** (millionths of a dollar) — an integer, so costs sum
   * in the database without the drift floating-point dollars would accumulate
   * over hundreds of thousands of rows. */
  microUsd: number;
  /** True when the model had no price entry (observed or seeded) and
   * `FALLBACK_PRICE` was used, so this is an upper bound rather than the
   * real cost. */
  estimated: boolean;
};

/**
 * Cost of one call at the rates of the model that served it.
 *
 * The unit conversion is a happy accident worth naming: a price is USD per
 * 10^6 tokens and a micro-USD is 10^-6 USD, so `tokens x usdPerMillion` *is*
 * the cost in micro-USD, with no scaling factor to get wrong.
 */
export function usageCost(model: string, tokens: UsageTokens): UsageCost {
  const price = resolveRate(model);
  if (price.estimated && !warnedModels.has(model)) {
    warnedModels.add(model);
    console.warn(
      `[ai] no price entry for model "${model}" — charging usage at the pessimistic FALLBACK_PRICE. Add it to MODEL_PRICES in packages/ai/src/model-pricing.ts.`,
    );
  }

  const cached = Math.min(Math.max(tokens.cachedInputTokens ?? 0, 0), tokens.inputTokens);
  const uncachedInput = tokens.inputTokens - cached;
  const cachedRate = price.cachedInput ?? price.input;

  return {
    microUsd: Math.round(
      uncachedInput * price.input + cached * cachedRate + tokens.outputTokens * price.output,
    ),
    estimated: price.estimated,
  };
}

/**
 * What a call is actually charged for, in micro-USD — `usageCost`'s
 * `microUsd` with this model's `margin` applied on top.
 *
 * Kept as a separate function, taking the already-computed cost rather than
 * recomputing it from tokens, so the two numbers can never be confused for
 * each other at a call site: `usageCost` is the frozen `LlmUsage.costMicroUsd`
 * write (true provider cost — see the file doc comment and D3 in
 * docs/plans/credit-metering-hardening.md), and this is the input to
 * `milliCreditsForCostMicroUsd`/`settleHold` in run-llm.ts. Passing the same
 * `microUsd` through both a `costMicroUsd` write and this function is fine —
 * that's the "shipped inert" case — but only this one is ever allowed to feed
 * the debit.
 *
 * Looks the price up the same way `usageCost` does (a priced model, or
 * `FALLBACK_PRICE`) so a margin set on `FALLBACK_PRICE` — none is, today,
 * see its doc comment — would apply consistently to whatever unpriced model
 * triggered it.
 *
 * Rounds and floors at zero: a fractional micro-USD can't be debited, and a
 * misconfigured negative `margin` must not turn a debit into a credit grant.
 */
export function chargeableMicroUsd(model: string, costMicroUsd: number): number {
  const price = MODEL_PRICES[model] ?? FALLBACK_PRICE;
  const margin = price.margin ?? 1.0;
  return Math.max(0, Math.round(costMicroUsd * margin));
}

/** Micro-USD as a short display string, e.g. 1_234_567 -> "$1.23". Cents are
 * the smallest unit worth showing in a UI; sub-cent totals read as "<$0.01"
 * rather than as "$0.00", which looks like nothing happened. */
export function formatMicroUsd(microUsd: number): string {
  if (microUsd > 0 && microUsd < 10_000) return "<$0.01";
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}
