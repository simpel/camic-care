import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FALLBACK_PRICE,
  MODEL_PRICES,
  type ModelPrice,
  chargeableMicroUsd,
  formatMicroUsd,
  isPricedModel,
  usageCost,
} from "./model-pricing";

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

describe("chargeableMicroUsd", () => {
  /** Ships-inert guard: every entry in MODEL_PRICES is at margin 1.0 today
   * (nothing sets `margin` yet — see the field's doc comment), so the charge
   * must equal the recorded cost byte-for-byte until someone deliberately
   * opts a model in. */
  it("charges exactly the recorded cost when no margin is set", () => {
    for (const model of Object.keys(MODEL_PRICES)) {
      expect(MODEL_PRICES[model]?.margin).toBeUndefined();
    }

    const cost = usageCost("openai/gpt-5-mini", { inputTokens: 4_000, outputTokens: 300 });

    expect(chargeableMicroUsd("openai/gpt-5-mini", cost.microUsd)).toBe(cost.microUsd);
  });

  it("charges the fallback rate's default margin (none set) for an unpriced model", () => {
    expect(FALLBACK_PRICE.margin).toBeUndefined();

    const cost = 12_345;

    expect(chargeableMicroUsd(`test/unpriced-${Math.random()}`, cost)).toBe(cost);
  });

  /**
   * The important case (D3 / requirement 3): a margin scales what's debited
   * without ever touching what's recorded as cost. `LlmUsage.costMicroUsd`
   * is written from `usageCost` alone — this test pins that `chargeableMicroUsd`
   * is a separate, additive step rather than something that could leak back
   * into the cost calculation, which would make `/admin/billing`'s margin
   * view compare a marked-up number against itself and always read zero.
   */
  it("scales the charge on a margin without touching the recorded cost", () => {
    const model = "openai/gpt-5-mini";
    const original = MODEL_PRICES[model] as ModelPrice;
    MODEL_PRICES[model] = { ...original, margin: 2 };

    try {
      const cost = usageCost(model, { inputTokens: 4_000, outputTokens: 300 });
      const charged = chargeableMicroUsd(model, cost.microUsd);

      expect(charged).toBe(cost.microUsd * 2);
      // The recorded cost itself never moves — only the charge derived from it.
      expect(usageCost(model, { inputTokens: 4_000, outputTokens: 300 }).microUsd).toBe(
        cost.microUsd,
      );
    } finally {
      MODEL_PRICES[model] = original;
    }
  });

  /** Rounding/sign guard: a margin multiplication must always land on a whole,
   * non-negative micro-USD amount — never a fraction (can't debit part of a
   * micro-USD) and never negative (a misconfigured margin must not turn a
   * debit into a credit grant). */
  it("rounds to a whole, non-negative micro-USD amount", () => {
    const model = "test/margin-rounding";
    const original = MODEL_PRICES[model];
    MODEL_PRICES[model] = { input: 1, output: 1, margin: 0.333 };

    try {
      const charged = chargeableMicroUsd(model, 100);
      expect(Number.isInteger(charged)).toBe(true);
      expect(charged).toBeGreaterThanOrEqual(0);
      expect(charged).toBe(Math.round(100 * 0.333));
    } finally {
      if (original) MODEL_PRICES[model] = original;
      else delete MODEL_PRICES[model];
    }

    const negModel = "test/margin-negative";
    MODEL_PRICES[negModel] = { input: 1, output: 1, margin: -2 };
    try {
      expect(chargeableMicroUsd(negModel, 100)).toBe(0);
    } finally {
      delete MODEL_PRICES[negModel];
    }
  });

  /** Zero cost stays zero regardless of margin — a metering gap must never
   * become a debit just because a model happens to carry a margin. */
  it("keeps a zero cost at zero regardless of margin", () => {
    const model = "test/margin-zero-cost";
    MODEL_PRICES[model] = { input: 1, output: 1, margin: 5 };

    try {
      expect(chargeableMicroUsd(model, 0)).toBe(0);
    } finally {
      delete MODEL_PRICES[model];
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
