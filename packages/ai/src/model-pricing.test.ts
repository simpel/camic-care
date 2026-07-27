import { afterEach, describe, expect, it, vi } from "vitest";
import { FALLBACK_PRICE, MODEL_PRICES, formatMicroUsd, isPricedModel, usageCost } from "./model-pricing";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("usageCost", () => {
  /** A price is USD per 1M tokens and a micro-USD is a millionth of a dollar,
   * so `tokens x rate` is already the cost — this pins that identity down. */
  it("costs a call at the model's input and output rates", () => {
    // gpt-5-mini: $0.25 / 1M in, $2.00 / 1M out.
    const cost = usageCost("openai/gpt-5-mini", {
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
    });

    expect(cost).toEqual({ microUsd: 2_250_000, estimated: false }); // $2.25
  });

  it("bills cached input at the discounted rate", () => {
    const uncached = usageCost("openai/gpt-5-mini", {
      inputTokens: 100_000,
      outputTokens: 0,
    });
    const allCached = usageCost("openai/gpt-5-mini", {
      inputTokens: 100_000,
      cachedInputTokens: 100_000,
      outputTokens: 0,
    });

    expect(uncached.microUsd).toBe(25_000); // 100k x $0.25/1M
    expect(allCached.microUsd).toBe(2_500); // ...at a tenth of the rate
  });

  /** The cached count is a *subset* of inputTokens. A provider reporting more
   * cached than input (or a negative) must not turn into a discount on tokens
   * that were never sent. */
  it("clamps a nonsensical cached count into the input it belongs to", () => {
    const cost = usageCost("openai/gpt-5-mini", {
      inputTokens: 1_000,
      cachedInputTokens: 999_999,
      outputTokens: 0,
    });

    // Every input token treated as cached, and nothing beyond them.
    expect(cost.microUsd).toBe(Math.round(1_000 * 0.025));
  });

  /** Where a provider's cache discount isn't confirmed, the full input rate is
   * used — overstating cost rather than understating it. */
  it("falls back to the input rate when a model has no cached rate", () => {
    expect(MODEL_PRICES["amazon/nova-micro"]?.cachedInput).toBeUndefined();

    const cost = usageCost("amazon/nova-micro", {
      inputTokens: 1_000_000,
      cachedInputTokens: 1_000_000,
      outputTokens: 0,
    });

    expect(cost.microUsd).toBe(35_000); // the uncached rate, $0.035 / 1M
  });

  /**
   * The important failure mode: the plan's allowance is denominated in cost,
   * so a model that costs nothing is a model anyone can use without limit. An
   * unknown model is charged pessimistically instead, and flagged.
   */
  it("charges an unknown model at the fallback rate, flagged, warning once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const model = `test/unpriced-${Math.random()}`;
    const tokens = { inputTokens: 1_000, outputTokens: 500 };

    const first = usageCost(model, tokens);
    const second = usageCost(model, tokens);

    expect(first.microUsd).toBe(
      Math.round(1_000 * FALLBACK_PRICE.input + 500 * FALLBACK_PRICE.output),
    );
    expect(first.microUsd).toBeGreaterThan(0);
    expect(first.estimated).toBe(true);
    expect(second).toEqual(first);
    expect(isPricedModel(model)).toBe(false);
    // Noisy once per model, not once per call.
    expect(warn).toHaveBeenCalledTimes(1);
  });

  /** The fallback has to be at least as expensive as anything we'd actually
   * configure, or "unpriced" becomes a discount. */
  it("keeps the fallback rate at or above every priced model", () => {
    for (const [model, price] of Object.entries(MODEL_PRICES)) {
      expect(price.input, `${model} input`).toBeLessThanOrEqual(FALLBACK_PRICE.input);
      expect(price.output, `${model} output`).toBeLessThanOrEqual(FALLBACK_PRICE.output);
    }
  });
});

describe("formatMicroUsd", () => {
  it("shows sub-cent totals as such rather than as $0.00", () => {
    expect(formatMicroUsd(0)).toBe("$0.00");
    expect(formatMicroUsd(1_200)).toBe("<$0.01");
    expect(formatMicroUsd(1_234_567)).toBe("$1.23");
  });
});
