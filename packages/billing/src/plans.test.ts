import { describe, expect, it } from "vitest";
import { INCLUDED_USAGE_SHARE, formatCents, formatUsageUsd, includedUsageMicroUsd } from "./plans";

/**
 * The plan is one dial (`INCLUDED_USAGE_SHARE`) applied to the flat plan
 * price to get the internal soft-cap allowance — the arithmetic invariant
 * that dial has to keep. There's no billed overage anymore (see the file doc
 * comment in plans.ts), so this is a soft cap, not an invoice line.
 */
describe("plan derivation", () => {
  it("includes exactly the configured share of the fee as usage", () => {
    // $1.99 x 60% = $1.194, expressed in micro-USD.
    expect(includedUsageMicroUsd(199)).toBe(1_194_000);
    expect(includedUsageMicroUsd(199) / 1_000_000).toBeCloseTo(
      (199 / 100) * INCLUDED_USAGE_SHARE,
      6,
    );
  });
});

describe("formatUsageUsd", () => {
  it("reads as money, and never rounds real usage to nothing", () => {
    expect(formatUsageUsd(includedUsageMicroUsd(199))).toBe("$1.19");
    expect(formatUsageUsd(0)).toBe("$0.00");
    // A single short chat turn — visible as "some", not as zero.
    expect(formatUsageUsd(4_000)).toBe("<$0.01");
  });
});

describe("formatCents", () => {
  it("drops the decimals on whole dollars", () => {
    expect(formatCents(900)).toBe("$9");
    expect(formatCents(2_000)).toBe("$20");
    expect(formatCents(1_050)).toBe("$10.50");
    expect(formatCents(199)).toBe("$1.99");
  });
});
