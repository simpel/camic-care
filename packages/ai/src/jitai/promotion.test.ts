import { describe, expect, it } from "vitest";
import {
  decidePromotion,
  MIN_EFFECTIVE_SAMPLE_FRACTION,
  MIN_TRAINING_CLUSTERS,
  type PromotionInput,
} from "./promotion";

/** A run that clears every gate. Each test spoils exactly one thing, so a
 * failure names the gate that fired rather than the fixture. */
function clearing(overrides: Partial<PromotionInput> = {}): PromotionInput {
  return {
    learningEnabled: true,
    rowsUsed: 1200,
    clusters: 80,
    minTrainingRows: 500,
    candidateFeatureSpecVersion: 1,
    candidateRewardVersion: 1,
    configFeatureSpecVersion: 1,
    configRewardVersion: 1,
    differenceEstimate: 0.06,
    differenceStdErr: 0.02,
    promotionMarginStdErrs: 1,
    effectiveSampleSize: 900,
    ...overrides,
  };
}

describe("decidePromotion", () => {
  it("promotes a candidate that clears every gate", () => {
    const decision = decidePromotion(clearing());
    expect(decision.promote).toBe(true);
    expect(decision.marginStdErrs).toBeCloseTo(3, 5);
    // A promotion says why too. The refusal reasons are useless for comparison
    // without one.
    expect(decision.reason).toMatch(/Promoted/);
  });

  it("refuses when there is no estimate", () => {
    expect(decidePromotion(clearing({ differenceEstimate: null })).promote).toBe(false);
    expect(decidePromotion(clearing({ differenceStdErr: null })).promote).toBe(false);
    expect(decidePromotion(clearing({ differenceEstimate: null })).marginStdErrs).toBeNull();
  });

  it("refuses a version mismatch rather than coercing one", () => {
    // A coefficient means nothing against a vector of a different shape, and
    // this is the last place that can still say so.
    const featureDrift = decidePromotion(clearing({ candidateFeatureSpecVersion: 2 }));
    expect(featureDrift.promote).toBe(false);
    expect(featureDrift.reason).toMatch(/Version mismatch/);

    const rewardDrift = decidePromotion(clearing({ candidateRewardVersion: 2 }));
    expect(rewardDrift.promote).toBe(false);
    expect(rewardDrift.reason).toMatch(/Version mismatch/);
  });

  it("refuses below the row floor", () => {
    const decision = decidePromotion(clearing({ rowsUsed: 499, minTrainingRows: 500 }));
    expect(decision.promote).toBe(false);
    expect(decision.reason).toMatch(/499 usable against a floor of 500/);
  });

  it("refuses a thousand rows from a handful of people", () => {
    // The floor `minTrainingRows` cannot express, and the one that matters
    // more: the error bar is between-person variation, so six people taking
    // two hundred turns each is not what the row count implies.
    const decision = decidePromotion(
      clearing({ rowsUsed: 1200, clusters: MIN_TRAINING_CLUSTERS - 1 }),
    );
    expect(decision.promote).toBe(false);
    expect(decision.reason).toMatch(/Too few people/);
  });

  it("refuses when the estimate rests on a fraction of the data", () => {
    const rowsUsed = 1000;
    const decision = decidePromotion(
      clearing({
        rowsUsed,
        effectiveSampleSize: rowsUsed * MIN_EFFECTIVE_SAMPLE_FRACTION - 1,
      }),
    );
    expect(decision.promote).toBe(false);
    expect(decision.reason).toMatch(/too little of the data/);
  });

  it("refuses a difference with no error bar", () => {
    // Zero is not certainty here — it means no between-person variation was
    // observed at all, and dividing by it would report an infinite margin.
    const decision = decidePromotion(clearing({ differenceStdErr: 0 }));
    expect(decision.promote).toBe(false);
    expect(decision.reason).toMatch(/No error bar/);
  });

  it("refuses a margin inside the error bar", () => {
    const decision = decidePromotion(
      clearing({ differenceEstimate: 0.01, differenceStdErr: 0.02 }),
    );
    expect(decision.promote).toBe(false);
    expect(decision.marginStdErrs).toBeCloseTo(0.5, 5);
    expect(decision.reason).toMatch(/Inside the error bar/);
  });

  it("refuses a candidate that is worse", () => {
    const decision = decidePromotion(clearing({ differenceEstimate: -0.06 }));
    expect(decision.promote).toBe(false);
    expect(decision.marginStdErrs).toBeCloseTo(-3, 5);
  });

  it("honours a raised margin", () => {
    // The knob an operator turns when they want a higher bar than one standard
    // error. Same estimate, different verdict.
    const estimate = { differenceEstimate: 0.04, differenceStdErr: 0.02 };
    expect(decidePromotion(clearing({ ...estimate, promotionMarginStdErrs: 1 })).promote).toBe(true);
    expect(decidePromotion(clearing({ ...estimate, promotionMarginStdErrs: 3 })).promote).toBe(false);
  });

  it("reports the margin it would have promoted on when learning is off", () => {
    // The reason the switch is read last. "Cleared 3 standard errors, learner
    // off" is something an operator can act on; a run that short-circuits on
    // the switch tells them nothing they did not already know.
    const decision = decidePromotion(clearing({ learningEnabled: false }));
    expect(decision.promote).toBe(false);
    expect(decision.marginStdErrs).toBeCloseTo(3, 5);
    expect(decision.reason).toMatch(/Cleared the margin/);
    expect(decision.reason).toMatch(/learning is switched off/);
  });

  it("does not blame the switch for a candidate that failed on its own", () => {
    // Ordering, asserted: a run with the learner off *and* too few rows has to
    // say "too few rows", because turning the switch on would not have helped.
    const decision = decidePromotion(clearing({ learningEnabled: false, rowsUsed: 10 }));
    expect(decision.reason).toMatch(/Too few matured decisions/);
    expect(decision.reason).not.toMatch(/switched off/);
  });

  it("always explains itself", () => {
    // The database enforces this too — a non-promoting run without a reason
    // violates a CHECK constraint — so the two guards agree on purpose.
    const cases: Partial<PromotionInput>[] = [
      {},
      { differenceEstimate: null },
      { candidateRewardVersion: 9 },
      { rowsUsed: 1 },
      { clusters: 2 },
      { effectiveSampleSize: 1 },
      { differenceStdErr: 0 },
      { differenceEstimate: 0 },
      { learningEnabled: false },
    ];
    for (const overrides of cases) {
      expect(decidePromotion(clearing(overrides)).reason.length).toBeGreaterThan(20);
    }
  });
});
