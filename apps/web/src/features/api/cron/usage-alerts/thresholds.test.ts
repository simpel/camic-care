import { describe, expect, it } from "vitest";
import { LOW_CREDITS_SHARE, pendingAlertKinds } from "./thresholds";

const TIER_CREDITS = 400;

describe("pendingAlertKinds", () => {
  it("says nothing while the balance is comfortably above the threshold", () => {
    expect(
      pendingAlertKinds({
        creditsBalance: TIER_CREDITS,
        tierCredits: TIER_CREDITS,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it("warns at the low-credits threshold, not only once it's gone", () => {
    const atThreshold = Math.floor(TIER_CREDITS * LOW_CREDITS_SHARE);

    expect(
      pendingAlertKinds({
        creditsBalance: atThreshold + 1,
        tierCredits: TIER_CREDITS,
        alreadySent: [],
      }),
    ).toEqual([]);
    expect(
      pendingAlertKinds({
        creditsBalance: atThreshold,
        tierCredits: TIER_CREDITS,
        alreadySent: [],
      }),
    ).toEqual(["low_credits"]);
  });

  /** The point of the claim rows: one alert per threshold per period. */
  it("never repeats a kind that was already sent", () => {
    expect(
      pendingAlertKinds({
        creditsBalance: 1,
        tierCredits: TIER_CREDITS,
        alreadySent: ["low_credits"],
      }),
    ).toEqual([]);
  });

  /** A zero tier grant can't be "20% left" if this divided blindly. */
  it("can't be triggered by a zero tier grant", () => {
    expect(
      pendingAlertKinds({
        creditsBalance: 0,
        tierCredits: 0,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  /** Zero balance is already a hard block (see entitlements.ts) — nothing
   * left to warn about, and no time left to act on the warning. */
  it("doesn't fire once the balance has already hit zero", () => {
    expect(
      pendingAlertKinds({
        creditsBalance: 0,
        tierCredits: TIER_CREDITS,
        alreadySent: [],
      }),
    ).toEqual([]);
  });
});
