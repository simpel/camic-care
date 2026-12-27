import { describe, expect, it } from "vitest";
import {
  computeReward,
  CURRENT_REWARD_VERSION,
  REWARD_WEIGHTS,
  type RewardInputs,
} from "./reward";

/** A decision point where we stayed quiet and nothing else happened — the
 * baseline every other case varies from. */
const QUIET: RewardInputs = {
  offered: false,
  started: false,
  completed: false,
  dismissed: false,
  preDistress: null,
  postDistress: null,
  proximityDrop: null,
  dosage: 0,
};

const weights = REWARD_WEIGHTS[CURRENT_REWARD_VERSION]!;

describe("computeReward", () => {
  it("is defined for the stay-quiet arm", () => {
    // The property the whole design rests on: a reward exists for doing
    // nothing, so offering and not offering are comparable at all.
    const r = computeReward(QUIET);
    expect(r.total).toBe(0);
    expect(r.version).toBe(CURRENT_REWARD_VERSION);
  });

  it("credits practice that happened without an offer", () => {
    // Someone reaching for a technique unprompted is the null arm earning
    // reward. If this scored zero, the policy would learn that silence is
    // always worthless and offer constantly.
    const r = computeReward({ ...QUIET, started: true, completed: true });
    expect(r.total).toBeCloseTo(weights.started + weights.completed, 10);
    expect(r.terms.burden).toBe(0);
  });

  it("records unmeasured components instead of scoring them as zero change", () => {
    const r = computeReward({ ...QUIET, offered: true, started: true });
    expect(r.unmeasured).toEqual(["relief", "proximityDrop"]);
    expect(r.terms.relief).toBe(0);
    expect(r.terms.proximityDrop).toBe(0);
  });

  it("distinguishes a measured no-change from a missing reading", () => {
    const noChange = computeReward({ ...QUIET, preDistress: 6, postDistress: 6 });
    const noReading = computeReward({ ...QUIET, preDistress: 6, postDistress: null });

    // Same total — both contribute nothing to the score.
    expect(noChange.total).toBe(noReading.total);
    // Different meaning, and the breakdown is where that survives.
    expect(noChange.unmeasured).not.toContain("relief");
    expect(noReading.unmeasured).toContain("relief");
  });

  it("scores relief as a fraction of the distress scale", () => {
    const full = computeReward({ ...QUIET, preDistress: 10, postDistress: 0 });
    expect(full.terms.relief).toBeCloseTo(weights.relief, 10);

    const partial = computeReward({ ...QUIET, preDistress: 8, postDistress: 6 });
    expect(partial.terms.relief).toBeCloseTo(weights.relief * 0.2, 10);
  });

  it("penalises a session that made things worse", () => {
    // The direction that matters most and is easiest to accidentally clamp
    // away. Distress rising must cost reward, not merely fail to earn it.
    const worse = computeReward({ ...QUIET, preDistress: 3, postDistress: 8 });
    expect(worse.terms.relief).toBeLessThan(0);
    expect(worse.total).toBeLessThan(0);
  });

  it("does not let one term exceed its weight however extreme the input", () => {
    const absurd = computeReward({
      ...QUIET,
      preDistress: 10,
      postDistress: 0,
      proximityDrop: 50,
    });
    expect(absurd.terms.relief).toBeCloseTo(weights.relief, 10);
    expect(absurd.terms.proximityDrop).toBeCloseTo(weights.proximityDrop, 10);
  });

  it("charges burden only when an offer was actually made", () => {
    // If burden were charged on every decision point it would be a constant
    // shift that cancels out of the offer-versus-quiet contrast, so the policy
    // could never learn to back off.
    const quietUnderLoad = computeReward({ ...QUIET, dosage: 1 });
    expect(quietUnderLoad.terms.burden).toBe(0);
    expect(quietUnderLoad.total).toBe(0);

    const offeredUnderLoad = computeReward({ ...QUIET, offered: true, dosage: 1 });
    expect(offeredUnderLoad.terms.burden).toBeCloseTo(weights.burden, 10);
    expect(offeredUnderLoad.total).toBeLessThan(0);
  });

  it("grows burden faster than linearly in dosage", () => {
    const half = computeReward({ ...QUIET, offered: true, dosage: 0.5 }).terms.burden;
    const full = computeReward({ ...QUIET, offered: true, dosage: 1 }).terms.burden;
    // Quadratic: half the load costs a quarter of the penalty, not half.
    expect(Math.abs(full)).toBeCloseTo(Math.abs(half) * 4, 10);
  });

  it("clamps dosage rather than trusting the caller's normalisation", () => {
    const overNormalised = computeReward({ ...QUIET, offered: true, dosage: 3 });
    expect(overNormalised.terms.burden).toBeCloseTo(weights.burden, 10);
  });

  it("costs a dismissal less than a completed session earns", () => {
    // The stated cost asymmetry: showing a card someone waves away is cheap,
    // missing a moment that would have helped is not.
    const dismissed = computeReward({ ...QUIET, offered: true, dismissed: true });
    const completed = computeReward({ ...QUIET, offered: true, started: true, completed: true });
    expect(Math.abs(dismissed.total)).toBeLessThan(completed.total);
  });

  it("keeps the best achievable outcome bounded at 1", () => {
    const best = computeReward({
      ...QUIET,
      offered: true,
      started: true,
      completed: true,
      preDistress: 10,
      postDistress: 0,
      proximityDrop: 1,
      dosage: 0,
    });
    expect(best.total).toBeCloseTo(1, 10);
  });

  it("throws on a reward version this build does not know", () => {
    // Reaching here means two versions got mixed in one training batch, which
    // is worse than a crash: it would silently rescore old rows.
    expect(() => computeReward(QUIET, 999)).toThrow(/Unknown reward version/);
  });

  it("rounds stored values to four decimals", () => {
    const r = computeReward({ ...QUIET, preDistress: 7, postDistress: 4 });
    expect(r.terms.relief).toBe(0.09);
    expect(Number.isFinite(r.total)).toBe(true);
  });
});
