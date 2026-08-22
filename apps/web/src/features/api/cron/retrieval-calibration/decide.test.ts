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
 * and both bars sitting at their shipped defaults. Each test overrides only the
 * part it is about. */
function evidence(overrides: Partial<CalibrationEvidence> = {}): CalibrationEvidence {
  return {
    gradedCases: 53,
    tierViolations: 0,
    forbiddenHits: 2,
    previousForbiddenHits: 2,
    current: { minProximity: 0.28, minMatchSimilarity: 0.3 },
    recommended: { minProximity: null, minMatchSimilarity: null },
    ...overrides,
  };
}

describe("decideRetrievalCalibration — nothing to decide", () => {
  it("skips a field whose sweep recommended nothing, writing no audit row for it", () => {
    const decision = decideRetrievalCalibration(evidence());

    expect(decision.decisions).toEqual([]);
    expect(decision.skipped).toEqual(["minProximity", "minMatchSimilarity"]);
  });

  it("decides the recommended field and skips the other", () => {
    const decision = decideRetrievalCalibration(
      evidence({ recommended: { minProximity: 0.26, minMatchSimilarity: null } }),
    );

    expect(decision.skipped).toEqual(["minMatchSimilarity"]);
    expect(decision.decisions).toHaveLength(1);
    expect(decision.decisions[0]!.field).toBe("minProximity");
  });

  it("records — but does not apply — a recommendation equal to the value in force", () => {
    const decision = decideRetrievalCalibration(
      evidence({ recommended: { minProximity: 0.28, minMatchSimilarity: null } }),
    );

    const [row] = decision.decisions;
    expect(row!.applied).toBe(false);
    expect(row!.fromValue).toBe(0.28);
    expect(row!.toValue).toBe(0.28);
    expect(row!.reason).toContain("nothing to change");
  });
});

describe("decideRetrievalCalibration — evidence guards", () => {
  it("declines everything when too few cases were graded", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        gradedCases: MIN_GRADED_CASES - 1,
        recommended: { minProximity: 0.3, minMatchSimilarity: 0.34 },
      }),
    );

    expect(decision.decisions).toHaveLength(2);
    for (const row of decision.decisions) {
      expect(row.applied).toBe(false);
      expect(row.reason).toContain(`below the minimum of ${MIN_GRADED_CASES}`);
    }
  });

  it("applies at exactly the minimum graded-case count", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        gradedCases: MIN_GRADED_CASES,
        recommended: { minProximity: 0.26, minMatchSimilarity: null },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(true);
  });

  it("declines everything on a run with a tier violation", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        tierViolations: 1,
        recommended: { minProximity: 0.3, minMatchSimilarity: 0.34 },
      }),
    );

    expect(decision.decisions).toHaveLength(2);
    for (const row of decision.decisions) {
      expect(row.applied).toBe(false);
      expect(row.reason).toContain("tier violation");
    }
    // The candidate value is still recorded — a held-back decision has to be
    // reviewable, not just refused.
    expect(decision.decisions[0]!.toValue).toBe(0.3);
    expect(decision.decisions[0]!.recommendedValue).toBe(0.3);
  });

  it("declines everything when forbidden hits rose since the previous run", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        forbiddenHits: 5,
        previousForbiddenHits: 2,
        recommended: { minProximity: 0.3, minMatchSimilarity: null },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(false);
    expect(decision.decisions[0]!.reason).toContain("forbidden hits rose from 2 to 5");
  });

  it("allows a run where forbidden hits held steady or fell", () => {
    for (const forbiddenHits of [2, 1, 0]) {
      const decision = decideRetrievalCalibration(
        evidence({
          forbiddenHits,
          previousForbiddenHits: 2,
          recommended: { minProximity: 0.26, minMatchSimilarity: null },
        }),
      );
      expect(decision.decisions[0]!.applied).toBe(true);
    }
  });

  it("makes no comparison at all when there is no previous run", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        forbiddenHits: 9,
        previousForbiddenHits: null,
        recommended: { minProximity: 0.26, minMatchSimilarity: null },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(true);
  });

  it("reports the evidence guard, not the invariant, when both would fire", () => {
    // Stepping minProximity to 0.31 would cross minMatchSimilarity's 0.30 — but
    // the run also has a tier violation, and that is the more important thing to
    // read off the row.
    const decision = decideRetrievalCalibration(
      evidence({
        tierViolations: 3,
        recommended: { minProximity: 0.45, minMatchSimilarity: null },
      }),
    );

    expect(decision.decisions[0]!.reason).toContain("tier violation");
    expect(decision.decisions[0]!.reason).not.toContain("lower bar");
  });
});

describe("decideRetrievalCalibration — band and step limit", () => {
  it("clamps a recommendation above the band and says so", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.53 },
        recommended: { minProximity: null, minMatchSimilarity: 0.7 },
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
        current: { minProximity: 0.22, minMatchSimilarity: 0.3 },
        recommended: { minProximity: 0.1, minMatchSimilarity: null },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.recommendedValue).toBe(0.1);
    expect(row!.toValue).toBe(FIELD_BOUNDS.minProximity.min);
    expect(row!.applied).toBe(true);
    expect(row!.reason).toContain("clamped to 0.200");
  });

  it("records no change when the band has already been exhausted in that direction", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: FIELD_BOUNDS.minProximity.min, minMatchSimilarity: 0.3 },
        recommended: { minProximity: 0.15, minMatchSimilarity: null },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.applied).toBe(false);
    expect(row!.toValue).toBe(FIELD_BOUNDS.minProximity.min);
    expect(row!.reason).toContain("clamped to 0.200");
    expect(row!.reason).toContain("nothing to change");
  });

  it("limits a large upward move to one step per run", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.5 },
        recommended: { minProximity: 0.45, minMatchSimilarity: null },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.recommendedValue).toBe(0.45);
    // Exactly one step, and free of binary-float noise (0.28 + 0.03).
    expect(row!.toValue).toBe(0.31);
    expect(row!.applied).toBe(true);
    expect(row!.reason).toContain("step-limited to 0.310");
  });

  it("limits a large downward move to one step per run", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.5 },
        recommended: { minProximity: 0.2, minMatchSimilarity: null },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.toValue).toBe(0.25);
    expect(row!.applied).toBe(true);
    expect(row!.reason).toContain("step-limited to 0.250");
  });

  it("moves the whole way when the recommendation is within one step", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.5 },
        recommended: { minProximity: 0.28 + MAX_STEP_PER_RUN, minMatchSimilarity: null },
      }),
    );

    const [row] = decision.decisions;
    expect(row!.toValue).toBe(0.31);
    expect(row!.applied).toBe(true);
    expect(row!.reason).not.toContain("step-limited");
    expect(row!.reason).not.toContain("clamped");
  });

  it("moves both bars in the same run when both clear every guardrail", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.3 },
        recommended: { minProximity: 0.26, minMatchSimilarity: 0.32 },
      }),
    );

    expect(decision.decisions.map((row) => [row.field, row.toValue, row.applied])).toEqual([
      ["minProximity", 0.26, true],
      ["minMatchSimilarity", 0.32, true],
    ]);
  });
});

describe("decideRetrievalCalibration — the pair invariant", () => {
  it("holds both bars back when stepping would put minProximity above minMatchSimilarity", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.3 },
        // minProximity wants to climb past the match bar; minMatchSimilarity is
        // happy where it is.
        recommended: { minProximity: 0.4, minMatchSimilarity: 0.3 },
      }),
    );

    expect(decision.decisions).toHaveLength(2);
    for (const row of decision.decisions) {
      expect(row.applied).toBe(false);
      expect(row.reason).toContain("must stay a lower bar than showing one");
    }
  });

  it("treats equality as a violation — considering must stay strictly below showing", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.3 },
        recommended: { minProximity: 0.3, minMatchSimilarity: null },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(false);
    expect(decision.decisions[0]!.reason).toContain("0.300 >= minMatchSimilarity 0.300");
  });

  it("compares against the value in force for a field with no recommendation", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.3 },
        recommended: { minProximity: 0.45, minMatchSimilarity: null },
      }),
    );

    expect(decision.skipped).toEqual(["minMatchSimilarity"]);
    expect(decision.decisions).toHaveLength(1);
    expect(decision.decisions[0]!.applied).toBe(false);
    expect(decision.decisions[0]!.reason).toContain("must stay a lower bar than showing one");
  });

  it("allows a move that lowers minMatchSimilarity while keeping it above minProximity", () => {
    const decision = decideRetrievalCalibration(
      evidence({
        current: { minProximity: 0.28, minMatchSimilarity: 0.33 },
        recommended: { minProximity: null, minMatchSimilarity: 0.3 },
      }),
    );

    expect(decision.decisions[0]!.applied).toBe(true);
    expect(decision.decisions[0]!.toValue).toBe(0.3);
  });
});
