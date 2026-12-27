/**
 * What each model costs, so a token can be counted as what it actually is.
 *
 * **Source of truth, in resolution order:**
 * 1. `MODEL_PRICES` below — OpenAI list prices for the Azure deployments this
 *    app calls (`azure-models.ts`).
 * 2. `FALLBACK_PRICE` — a model with no entry at all.
 *
 * This is a config object, not env vars, because a price has three numbers to
 * it (input, cached input, output) rather than one. The `LlmUsage` row stores
 * a modeled cost alongside its token counts, and every downstream reader (the
 * admin cost panel, any margin question) sums that stored number instead of
 * re-deriving it — so a price change here never silently rewrites what
 * history cost.
 *
 * IMPORTANT, on trusting these numbers: they are published list prices,
 * entered by hand. Azure's own price for a deployment can differ from
 * OpenAI's page, and both change. So:
 * - Re-check the Azure pricing page before making a margin decision or
 *   changing a plan's included allowance on the strength of these.
 * - A model that isn't listed here is charged at `FALLBACK_PRICE`, which is
 *   deliberately expensive. Since the plan's allowance is denominated in cost
 *   (see @repo/billing's plans.ts), a null or zero cost would make an
 *   unpriced model *free to use* — an uncapped hole in the gate. Falling back
 *   pessimistic instead means the only consequence of a missing entry is that
 *   someone is charged too much usage for it, which the row flags
 *   (`costEstimated`) and the admin panel surfaces.
 */

/**
 * List price in USD per one million tokens.
 *
 * `cachedInput` is the discounted rate for prompt-cache *reads* (OpenAI bills
 * these at a fraction of the normal input rate, which
 * matters here because the chat system prompt is large and identical on every
 * turn). Omitted where the discount isn't confirmed — the cost then uses the
 * full input rate, which overstates rather than understates.
 *
 * Cache *writes* are not modeled: nothing in this repo requests explicit
 * caching, so the write count is zero, and OpenAI's automatic caching doesn't
 * charge for them.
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
};

/**
 * Keyed by the Azure deployment name that gets stored on `LlmUsage.model`, so a
 * row and its price line up exactly. `gpt-image-2` isn't here: images are
 * priced per image, in `admin-image.ts`'s `MODEL_CATALOG`.
 */
export const MODEL_PRICES: Record<string, ModelPrice> = {
  // Cache reads are 10% of the input rate.
  "gpt-6-luna": { input: 0.1, cachedInput: 0.01, output: 0.5 },
  // Embeddings bill input only.
  "text-embedding-3-small": { input: 0.02, output: 0 },
};

/**
 * Rate applied to a model with no entry above: well above gpt-6-luna, i.e. at
 * or above anything this app would plausibly be pointed at.
 *
 * Being wrong in this direction is recoverable — a user is charged more usage
 * than the call really cost, visibly, and adding the real rates fixes it. The
 * other direction (assume cheap, or assume free) silently gives away
 * unmetered model access, which is the failure this constant exists to
 * prevent.
 *
 * No margin lever here, deliberately: an unpriced model is already charged
 * pessimistically via the inflated `input`/`output` rates above, which is
 * the intended lever for "unknown model" risk — margin itself now lives
 * entirely on `ModelPreset.marginPercent`, orthogonal to which model a
 * preset points at.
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
 * Resolves a model's cost-side rate: its `MODEL_PRICES` entry, else
 * `FALLBACK_PRICE`. Margin is deliberately never read from here — it's a
 * pricing-side lever that only ever comes from the caller's resolved
 * `ModelPreset.marginPercent` (see `chargeableMicroUsd` below), so a
 * cost-side rate can never accidentally carry one.
 */
function resolveRate(model: string): { input: number; cachedInput?: number; output: number; estimated: boolean } {
  const seed = MODEL_PRICES[model];
  if (seed) return { input: seed.input, cachedInput: seed.cachedInput, output: seed.output, estimated: false };

  return { input: FALLBACK_PRICE.input, cachedInput: FALLBACK_PRICE.cachedInput, output: FALLBACK_PRICE.output, estimated: true };
}

/** Whether a model has a rate more specific than `FALLBACK_PRICE`. */
export function isPricedModel(model: string): boolean {
  return model in MODEL_PRICES;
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
 * `microUsd` with an admin-configured `ModelPreset.marginPercent` applied on
 * top (issue #162, part of #157's admin-configurable model presets).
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
 * `marginPercent` comes from the `ModelPreset` `run-llm.ts` resolved for this
 * call (via `getModel`/`feature-preset-cache.ts`) — no longer a per-model
 * code constant (the old, unused `ModelPrice.margin`, retired in favor of
 * this admin-editable lever). Unbounded, including negative, by design (see
 * `ModelPreset.marginPercent`'s schema doc comment).
 *
 * Rounds and floors at zero: a fractional micro-USD can't be debited, and a
 * misconfigured negative margin must not turn a debit into a credit grant.
 */
export function chargeableMicroUsd(costMicroUsd: number, marginPercent: number): number {
  return Math.max(0, Math.round(costMicroUsd * (1 + marginPercent / 100)));
}

/** Micro-USD as a short display string, e.g. 1_234_567 -> "$1.23". Cents are
 * the smallest unit worth showing in a UI; sub-cent totals read as "<$0.01"
 * rather than as "$0.00", which looks like nothing happened. */
export function formatMicroUsd(microUsd: number): string {
  if (microUsd > 0 && microUsd < 10_000) return "<$0.01";
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}
