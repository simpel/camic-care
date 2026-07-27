/**
 * What each model costs, so a token can be counted as what it actually is.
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

export function isPricedModel(model: string): boolean {
  return model in MODEL_PRICES;
}

/** What one call cost, and whether that number is real or a fallback. */
export type UsageCost = {
  /** Cost in **micro-USD** (millionths of a dollar) — an integer, so costs sum
   * in the database without the drift floating-point dollars would accumulate
   * over hundreds of thousands of rows. */
  microUsd: number;
  /** True when the model had no price entry and `FALLBACK_PRICE` was used, so
   * this is an upper bound rather than the real cost. */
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
  const known = MODEL_PRICES[model];
  if (!known && !warnedModels.has(model)) {
    warnedModels.add(model);
    console.warn(
      `[ai] no price entry for model "${model}" — charging usage at the pessimistic FALLBACK_PRICE. Add it to MODEL_PRICES in packages/ai/src/model-pricing.ts.`,
    );
  }
  const price = known ?? FALLBACK_PRICE;

  const cached = Math.min(Math.max(tokens.cachedInputTokens ?? 0, 0), tokens.inputTokens);
  const uncachedInput = tokens.inputTokens - cached;
  const cachedRate = price.cachedInput ?? price.input;

  return {
    microUsd: Math.round(
      uncachedInput * price.input + cached * cachedRate + tokens.outputTokens * price.output,
    ),
    estimated: !known,
  };
}

/** Micro-USD as a short display string, e.g. 1_234_567 -> "$1.23". Cents are
 * the smallest unit worth showing in a UI; sub-cent totals read as "<$0.01"
 * rather than as "$0.00", which looks like nothing happened. */
export function formatMicroUsd(microUsd: number): string {
  if (microUsd > 0 && microUsd < 10_000) return "<$0.01";
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}
