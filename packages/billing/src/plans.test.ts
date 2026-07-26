import { describe, expect, it } from "vitest";
import {
  BASE_PRICE_USD_CENTS,
  INCLUDED_USAGE_MICRO_USD,
  INCLUDED_USAGE_SHARE,
  OVERAGE_CENTS_PER_MICRO_USD,
  OVERAGE_USD_PER_USD_OF_USAGE,
  formatUsageUsd,
} from "./plans";

/**
 * The plan is one dial (`INCLUDED_USAGE_SHARE`) with everything else derived
 * from it, so these are the arithmetic invariants that dial has to keep. A
 * mistake here isn't a bug in a feature — it's the wrong number on an invoice.
 */
describe("plan derivation", () => {
  it("includes exactly the configured share of the fee as usage", () => {
    // $9.00 x 60% = $5.40, expressed in micro-USD.
    expect(INCLUDED_USAGE_MICRO_USD).toBe(5_400_000);
    expect(INCLUDED_USAGE_MICRO_USD / 1_000_000).toBeCloseTo(
      (BASE_PRICE_USD_CENTS / 100) * INCLUDED_USAGE_SHARE,
      6,
    );
  });

  it("prices overage at the same split as the included budget", () => {
    // One dollar of usage = 1,000,000 micro-USD; the rate is in cents.
    const dollarsChargedPerDollarOfUsage = (OVERAGE_CENTS_PER_MICRO_USD * 1_000_000) / 100;

    expect(dollarsChargedPerDollarOfUsage).toBeCloseTo(1 / INCLUDED_USAGE_SHARE, 9);
    expect(OVERAGE_USD_PER_USD_OF_USAGE).toBeCloseTo(dollarsChargedPerDollarOfUsage, 9);
  });

  /** The point of deriving the rate: overage can never be sold for less than
   * the usage cost us, whatever the share is set to. */
  it("never sells overage below cost", () => {
    expect(OVERAGE_CENTS_PER_MICRO_USD * 1_000_000).toBeGreaterThan(100);
  });

  /** Stripe's `unit_amount_decimal` accepts at most 12 decimal places, and
   * this rate is small enough to need nearly all of them — a rate that
   * stringifies to more would be rejected when creating the price. */
  it("stringifies the overage rate within Stripe's precision limit", () => {
    const asStripeSendsIt = OVERAGE_CENTS_PER_MICRO_USD.toFixed(12);

    expect(asStripeSendsIt).toBe("0.000166666667");
    expect(Number(asStripeSendsIt)).toBeGreaterThan(0);
    expect(asStripeSendsIt.split(".")[1]?.length).toBeLessThanOrEqual(12);
  });
});

describe("formatUsageUsd", () => {
  it("reads as money, and never rounds real usage to nothing", () => {
    expect(formatUsageUsd(INCLUDED_USAGE_MICRO_USD)).toBe("$5.40");
    expect(formatUsageUsd(0)).toBe("$0.00");
    // A single short chat turn — visible as "some", not as zero.
    expect(formatUsageUsd(4_000)).toBe("<$0.01");
  });
});
