import { describe, expect, it } from "vitest";
import { USAGE_ALERT_THRESHOLD } from "@repo/billing/plans";
import { pendingAlertKinds } from "./thresholds";

const INCLUDED = 5_400_000; // $5.40

describe("pendingAlertKinds", () => {
  it("says nothing while usage is comfortably inside the allowance", () => {
    expect(
      pendingAlertKinds({
        usedMicroUsd: INCLUDED / 2,
        includedMicroUsd: INCLUDED,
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
        alreadySent: [],
      }),
    ).toEqual([]);
    expect(
      pendingAlertKinds({
        usedMicroUsd: atThreshold,
        includedMicroUsd: INCLUDED,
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
        alreadySent: ["included"],
      }),
    ).toEqual([]);
  });

  /** A zero allowance would make every account "80% spent" if this divided
   * blindly. */
  it("can't be triggered by a zero allowance", () => {
    expect(
      pendingAlertKinds({
        usedMicroUsd: 0,
        includedMicroUsd: 0,
        alreadySent: [],
      }),
    ).toEqual([]);
  });
});
