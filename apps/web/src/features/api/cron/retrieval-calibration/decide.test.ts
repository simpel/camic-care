import { describe, expect, it } from "vitest";
import {
  decideRetrievalCalibration,
  FIELD_BOUNDS,
  MAX_STEP_PER_RUN,
  MIN_GRADED_CASES,
  type CalibrationEvidence,
} from "./decide";

/**
 * Every branch of the guardrail layer, exercised with no database, no embedded
 * catalogue and no Gateway key — which is the reason `decide.ts` is a separate
 * module from the route at all.
 *
 * These assert on `applied`, on the numbers, and on *fragments* of the reason
 * prose (enough to prove the right guardrail fired). Nothing here — and nothing
 * in the app — parses a reason string: it is written for the human reading
 * `SuggestionPolicyAdjustment`.
 */

/** A healthy run: plenty of graded cases, no violations, forbidden hits flat,
 * and the bar sitting at its shipped default. Each test overrides only the part
 * it is about. */
function evidence(overrides: Partial<CalibrationEvidence> = {}): CalibrationEvidence {
  return {
    gradedCases: 53,
    tierViolations: 0,
    forbiddenHits: 2,
    previousForbiddenHits: 2,
    current: { minMatchSimilarity: 0.3 },
    recommended: { minMatchSimilarity: null },
    ...overrides,
  };
}

describe("decideRetrievalCalibration — nothing to decide", () => {
  it("skips a field whose sweep recommended nothing, writing no audit row for it", () => {
    const decision = decideRetrievalCalibration(evidence());

    expect(decision.decisions).toEqual([]);
    expect(decision.skipped).toEqual(["minMatchSimilarity"]);
  });

  it("decides the field when the sweep recommended something", () => {
    const decision = decideRetrievalCalibration(
      evidence({ recommended: { minMatchSimilarity: 0.33 } }),
    );

    expect(decision.skipped).toEqual([]);
    expect(decision.decisions).toHaveLength(1);
    expect(decision.decisions[0]!.field).toBe("minMatchSimilarity");
  });

  it("records — but does not apply — a recommendation equal to the value in force", () => {
    const decision = decideRetrievalCalibration(
      evidence({ recommended: { minMatchSimilarity: 0.3 } }),
    );

    const [row] = decision.decisions;
    expect(row!.applied).toBe(false);
    expect(row!.fromValue).toBe(0.3);
    expect(row!.toValue).toBe(0.3);
    expect(row!.reason).toContain("nothing to change");
  });
});

describe("decideRetrievalCalibration — evidence guards", () => {
  it("declines when too few cases were graded", () => {
    // Doubles as a partial-run guard: an errored case is not a graded one, so a
    // run that died halfway cannot move a threshold.
    const decision = decideRetrievalCalibration(
      evidence({
        gradedCases: MIN_GRADED_CASES - 1,
        recommended: { minMatchSimilarity: 0.34 },
      }),
    );

    expect(decision.decisions).toHaveLength(1);
    expect(decision.decisions[0]!.applied).toBe(false);
    expect(decision.decisions[0]!.reason).toContain(`below the minimum of ${MIN_GRADED_CASES}`);
  });

  it("applies at exactly the minimum graded-case count", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        gradedCases: MIN_GRADED_CASES,
        recommended: { minMatchSimilarity: 0.32 },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(true);
  });

  it("declines on a run with a tier violation", () => {
    // The safety property the threshold sits on top of is broken. Nothing is
    // tuned until that is fixed, however good the recall looks.
    const decision = decideRetrievalCalibration(
      evidence({ tierViolations: 1, recommended: { minMatchSimilarity: 0.34 } }),
    );

    expect(decision.decisions[0]!.applied).toBe(false);
    expect(decision.decisions[0]!.reason).toContain("tier violation");
  });

  it("declines when forbidden hits rose since the previous run", () => {
    // Retrieval got less precise, which is not the moment to move the bar —
    // and the sweep's answer to a less precise index tends to be a *looser*
    // bar, the opposite of what is needed.
    const decision = decideRetrievalCalibration(
      evidence({
        forbiddenHits: 5,
        previousForbiddenHits: 2,
        recommended: { minMatchSimilarity: 0.34 },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(false);
    expect(decision.decisions[0]!.reason).toContain("forbidden");
  });

  it("allows a run where forbidden hits held steady or fell", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        forbiddenHits: 1,
        previousForbiddenHits: 2,
        recommended: { minMatchSimilarity: 0.32 },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(true);
  });

  it("makes no comparison at all when there is no previous run", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        forbiddenHits: 9,
        previousForbiddenHits: null,
        recommended: { minMatchSimilarity: 0.32 },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(true);
  });
});

describe("decideRetrievalCalibration — band and step limit", () => {
  it("clamps a recommendation above the band and says so", () => {
    // Clamped to the edge rather than declined: the sweep straining upward is
    // still information, and the edge of the band is the most it is trusted to
    // justify. Started near the top so the clamp is what binds, not the step.
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minMatchSimilarity: 0.54 },
        recommended: { minMatchSimilarity: 0.7 },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.recommendedValue).toBe(0.7);
    expect(row!.toValue).toBe(FIELD_BOUNDS.minMatchSimilarity.max);
    expect(row!.applied).toBe(true);
    expect(row!.reason).toContain("clamped to 0.550");
  });

  it("clamps a recommendation below the band", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minMatchSimilarity: 0.26 },
        recommended: { minMatchSimilarity: 0.1 },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.recommendedValue).toBe(0.1);
    expect(row!.toValue).toBe(FIELD_BOUNDS.minMatchSimilarity.min);
    expect(row!.applied).toBe(true);
    expect(row!.reason).toContain("clamped to 0.250");
  });

  it("records no change when the band has already been exhausted in that direction", () => {
    // Still recorded: "the eval looked and had nothing to change" is a real
    // result, and its absence would be indistinguishable from the job not
    // running at all.
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minMatchSimilarity: FIELD_BOUNDS.minMatchSimilarity.min },
        recommended: { minMatchSimilarity: 0.15 },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.applied).toBe(false);
    expect(row!.toValue).toBe(FIELD_BOUNDS.minMatchSimilarity.min);
    expect(row!.reason).toContain("nothing to change");
  });

  it("limits a large upward move to one step per run", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minMatchSimilarity: 0.3 },
        recommended: { minMatchSimilarity: 0.45 },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.recommendedValue).toBe(0.45);
    // Exactly one step, and free of binary-float noise (0.3 + 0.03).
    expect(row!.toValue).toBe(0.33);
    expect(row!.applied).toBe(true);
    expect(row!.reason).toContain("step-limited to 0.330");
  });

  it("limits a large downward move to one step per run", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minMatchSimilarity: 0.45 },
        recommended: { minMatchSimilarity: 0.26 },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.toValue).toBe(0.42);
    expect(row!.applied).toBe(true);
    expect(row!.reason).toContain("step-limited to 0.420");
  });

  it("moves the whole way when the recommendation is within one step", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minMatchSimilarity: 0.3 },
        recommended: { minMatchSimilarity: 0.3 + MAX_STEP_PER_RUN },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.toValue).toBe(0.33);
    expect(row!.applied).toBe(true);
    expect(row!.reason).not.toContain("step-limited");
    expect(row!.reason).not.toContain("clamped");
  });

  it("applies the bar when it clears every guardrail", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minMatchSimilarity: 0.3 },
        recommended: { minMatchSimilarity: 0.32 },
      }),
    );

    expect(decision.decisions.map((row) => [row.field, row.toValue, row.applied])).toEqual([
      ["minMatchSimilarity", 0.32, true],
    ]);
  });
});

