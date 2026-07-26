import { afterEach, describe, expect, it, vi } from "vitest";
import { MODEL_PRICES, formatMicroUsd, isPricedModel, usageCostMicroUsd } from "./model-pricing";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("usageCostMicroUsd", () => {
  /** A price is USD per 1M tokens and a micro-USD is a millionth of a dollar,
   * so `tokens x rate` is already the cost — this pins that identity down. */
  it("costs a call at the model's input and output rates", () => {
    // gpt-5-mini: $0.25 / 1M in, $2.00 / 1M out.
    const cost = usageCostMicroUsd("openai/gpt-5-mini", {
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
    });

    expect(cost).toBe(2_250_000); // $2.25
  });

  it("bills cached input at the discounted rate", () => {
    const uncached = usageCostMicroUsd("openai/gpt-5-mini", {
      inputTokens: 100_000,
      outputTokens: 0,
    });
    const allCached = usageCostMicroUsd("openai/gpt-5-mini", {
      inputTokens: 100_000,
      cachedInputTokens: 100_000,
      outputTokens: 0,
    });

    expect(uncached).toBe(25_000); // 100k x $0.25/1M
    expect(allCached).toBe(2_500); // ...at a tenth of the rate
  });

  /** The cached count is a *subset* of inputTokens. A provider reporting more
   * cached than input (or a negative) must not turn into a discount on tokens
   * that were never sent. */
  it("clamps a nonsensical cached count into the input it belongs to", () => {
    const cost = usageCostMicroUsd("openai/gpt-5-mini", {
      inputTokens: 1_000,
      cachedInputTokens: 999_999,
      outputTokens: 0,
    });

    // Every input token treated as cached, and nothing beyond them.
    expect(cost).toBe(Math.round(1_000 * 0.025));
  });

  /** Where a provider's cache discount isn't confirmed, the full input rate is
   * used — overstating cost rather than understating it. */
  it("falls back to the input rate when a model has no cached rate", () => {
    expect(MODEL_PRICES["amazon/nova-micro"]?.cachedInput).toBeUndefined();

    const cost = usageCostMicroUsd("amazon/nova-micro", {
      inputTokens: 1_000_000,
      cachedInputTokens: 1_000_000,
      outputTokens: 0,
    });

    expect(cost).toBe(35_000); // the uncached rate, $0.035 / 1M
  });

  /**
   * The important failure mode: an unknown model must not cost zero, which
   * would read downstream as "this usage was free" and quietly understate the
   * whole account.
   */
  it("returns null (never zero) for a model with no price entry, warning once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const model = `test/unpriced-${Math.random()}`;

    expect(usageCostMicroUsd(model, { inputTokens: 1_000, outputTokens: 500 })).toBeNull();
    expect(usageCostMicroUsd(model, { inputTokens: 1_000, outputTokens: 500 })).toBeNull();

    expect(isPricedModel(model)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe("formatMicroUsd", () => {
  it("shows sub-cent totals as such rather than as $0.00", () => {
    expect(formatMicroUsd(0)).toBe("$0.00");
    expect(formatMicroUsd(1_200)).toBe("<$0.01");
    expect(formatMicroUsd(1_234_567)).toBe("$1.23");
  });
});
