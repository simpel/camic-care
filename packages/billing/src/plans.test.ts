import { describe, expect, it } from "vitest";
import {
  BASE_PRICE_USD_CENTS,
  DEFAULT_OVERAGE_CAP_CENTS,
  INCLUDED_USAGE_MICRO_USD,
  INCLUDED_USAGE_SHARE,
  MAX_OVERAGE_CAP_CENTS,
  OVERAGE_CAP_CHOICES_CENTS,
  OVERAGE_CENTS_PER_MICRO_USD,
  OVERAGE_USD_PER_USD_OF_USAGE,
  formatCents,
  formatUsageUsd,
  isValidOverageCapCents,
  maxPeriodChargeCents,
  usageCapMicroUsd,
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

/**
 * The cap is the thing that makes opting into metered billing safe, so what a
 * subscriber is promised ("no more than this") and what the app enforces
 * ("stop spending here") have to be the same decision expressed twice.
 */
describe("extra-usage cap", () => {
  it("stops usage exactly where the chosen limit runs out", () => {
    // $10 of extra charge buys $6 of usage at the 60/40 split.
    expect(usageCapMicroUsd(1_000)).toBe(INCLUDED_USAGE_MICRO_USD + 6_000_000);
    expect(maxPeriodChargeCents(1_000)).toBe(BASE_PRICE_USD_CENTS + 1_000);
  });

  it("keeps the margin share at the cap, not just below it", () => {
    for (const cap of OVERAGE_CAP_CHOICES_CENTS) {
      const usageAtCapUsd = usageCapMicroUsd(cap) / 1_000_000;
      const chargedUsd = maxPeriodChargeCents(cap) / 100;
      // Spend a full period right up to the ceiling and the same 60% of
      // revenue went on model usage as at zero usage.
      expect(usageAtCapUsd / chargedUsd).toBeCloseTo(INCLUDED_USAGE_SHARE, 9);
    }
  });

  /** The limit decides how large an invoice may get, so it is never taken on
   * trust from a client. */
  it("only accepts one of the offered limits", () => {
    for (const cap of OVERAGE_CAP_CHOICES_CENTS) {
      expect(isValidOverageCapCents(cap)).toBe(true);
    }
    for (const bad of [0, -100, 999, 100_000, 12.5, "1000", null, undefined]) {
      expect(isValidOverageCapCents(bad)).toBe(false);
    }
  });

  it("offers a default and a maximum that are actually on offer", () => {
    expect(OVERAGE_CAP_CHOICES_CENTS).toContain(DEFAULT_OVERAGE_CAP_CENTS);
    expect(MAX_OVERAGE_CAP_CENTS).toBe(Math.max(...OVERAGE_CAP_CHOICES_CENTS));
  });
});

describe("formatCents", () => {
  it("drops the decimals on whole dollars", () => {
    expect(formatCents(900)).toBe("$9");
    expect(formatCents(2_000)).toBe("$20");
    expect(formatCents(1_050)).toBe("$10.50");
  });
});
