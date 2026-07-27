import { describe, expect, it } from "vitest";
import { USAGE_ALERT_THRESHOLD, usageCapMicroUsd } from "@repo/billing/plans";
import { pendingAlertKinds } from "./thresholds";

const INCLUDED = 5_400_000; // $5.40
const CAP = usageCapMicroUsd(1_000); // included + $10 of extra spend

describe("pendingAlertKinds", () => {
  it("says nothing while usage is comfortably inside the allowance", () => {
    expect(
      pendingAlertKinds({
        usedMicroUsd: INCLUDED / 2,
        includedMicroUsd: INCLUDED,
        capMicroUsd: null,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it("warns on the included allowance at the threshold, not after it's gone", () => {
    const atThreshold = Math.ceil(INCLUDED * USAGE_ALERT_THRESHOLD);

    expect(
      pendingAlertKinds({
        usedMicroUsd: atThreshold - 1,
        includedMicroUsd: INCLUDED,
        capMicroUsd: null,
        alreadySent: [],
      }),
    ).toEqual([]);
    expect(
      pendingAlertKinds({
        usedMicroUsd: atThreshold,
        includedMicroUsd: INCLUDED,
        capMicroUsd: null,
        alreadySent: [],
      }),
    ).toEqual(["included"]);
  });

  /** The point of the claim rows: one alert per threshold per period. */
  it("never repeats a kind that was already sent", () => {
    expect(
      pendingAlertKinds({
        usedMicroUsd: INCLUDED,
        includedMicroUsd: INCLUDED,
        capMicroUsd: null,
        alreadySent: ["included"],
      }),
    ).toEqual([]);
  });

  it("has no cap threshold when extra usage is off", () => {
    // Well past the included allowance, but with nothing billable behind it
    // there is no second wall to warn about.
    expect(
      pendingAlertKinds({
        usedMicroUsd: INCLUDED * 3,
        includedMicroUsd: INCLUDED,
        capMicroUsd: null,
        alreadySent: ["included"],
      }),
    ).toEqual([]);
  });

  it("warns on the chosen spend limit once extra usage is on", () => {
    expect(
      pendingAlertKinds({
        usedMicroUsd: Math.ceil(CAP * USAGE_ALERT_THRESHOLD),
        includedMicroUsd: INCLUDED,
        capMicroUsd: CAP,
        alreadySent: ["included"],
      }),
    ).toEqual(["cap"]);
  });

  /**
   * A single heavy day can cross both thresholds before the drain next runs.
   * The cap is the more urgent (they're already being billed), and the caller
   * records the rest as handled — a warning about a wall that was passed last
   * week is worse than no warning.
   */
  it("puts the cap first when both are due at once", () => {
    expect(
      pendingAlertKinds({
        usedMicroUsd: CAP,
        includedMicroUsd: INCLUDED,
        capMicroUsd: CAP,
        alreadySent: [],
      }),
    ).toEqual(["cap", "included"]);
  });

  /** A zero allowance would make every account "80% spent" if this divided
   * blindly. */
  it("can't be triggered by a zero allowance", () => {
    expect(
      pendingAlertKinds({
        usedMicroUsd: 0,
        includedMicroUsd: 0,
        capMicroUsd: null,
        alreadySent: [],
      }),
    ).toEqual([]);
  });
});
