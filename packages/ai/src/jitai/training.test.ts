import { describe, expect, it } from "vitest";
import { buildFeatures, FEATURE_COUNT, GENERIC_ARM, NONE_ARM } from "./features";
import { DecisionStateSchema } from "./state";
import {
  assembleTrainingRows,
  countSkipped,
  drawnArmId,
  type StoredDecision,
} from "./training";

/** Every state field has a default, so this is a real, complete state — the
 * one a fresh account's first turn produces. */
const STATE = DecisionStateSchema.parse({});
const VECTOR = () => new Array<number>(FEATURE_COUNT).fill(0.5);

function decision(overrides: Partial<StoredDecision> = {}): StoredDecision {
  return {
    id: "d1",
    profileId: "p1",
    action: "none",
    techniqueId: null,
    propensity: 0.4,
    state: STATE,
    reward: 0.3,
    candidates: [],
    ...overrides,
  };
}

describe("drawnArmId", () => {
  it("names the technique a veto blocked", () => {
    // The case the whole distinction exists for. Delivered action `none`,
    // technique named: the policy drew that arm, and its propensity is the
    // probability of that draw. Reading the delivered action instead would
    // attribute a technique draw to the null arm.
    expect(drawnArmId({ action: "none", techniqueId: "t7" })).toBe("t7");
  });

  it("distinguishes the generic offer from silence", () => {
    expect(drawnArmId({ action: "offer_generic", techniqueId: null })).toBe(GENERIC_ARM);
    expect(drawnArmId({ action: "none", techniqueId: null })).toBe(NONE_ARM);
  });

  it("names the technique that was offered", () => {
    expect(drawnArmId({ action: "offer_technique", techniqueId: "t2" })).toBe("t2");
  });
});

describe("assembleTrainingRows", () => {
  it("rebuilds the action set a decision was made over", () => {
    const stored = decision({
      action: "offer_technique",
      techniqueId: "t1",
      candidates: [
        { techniqueId: "t1", features: VECTOR() },
        { techniqueId: "t2", features: VECTOR() },
      ],
    });

    const { rows, skipped } = assembleTrainingRows([stored]);
    expect(countSkipped(skipped)).toBe(0);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.arms.map((arm) => arm.id)).toEqual([NONE_ARM, GENERIC_ARM, "t1", "t2"]);
    expect(rows[0]!.chosenId).toBe("t1");
    expect(rows[0]!.clusterId).toBe("p1");
  });

  it("recomputes the null arm exactly as the decision scored it", () => {
    // The claim that licenses recomputing these two arms at all: their vectors
    // depend on nothing but the stored state, so a rebuild is not an
    // approximation of what was scored — it is the same arithmetic.
    const { rows } = assembleTrainingRows([decision()]);
    expect(rows[0]!.arms[0]!.features).toEqual(
      buildFeatures({ state: STATE, action: { kind: "none" } }),
    );
  });

  it("reads technique vectors back rather than recomputing them", () => {
    // Stored vectors are honoured verbatim, including values today's catalogue
    // would no longer produce. That is the point: `durationMinutesMin` and
    // `proactiveTier` are admin-editable, and refitting history against
    // edited facets would model a world that never existed.
    const stale = VECTOR().map((_, index) => index / FEATURE_COUNT);
    const { rows } = assembleTrainingRows([
      decision({
        action: "offer_technique",
        techniqueId: "t1",
        candidates: [{ techniqueId: "t1", features: stale }],
      }),
    ]);
    expect(rows[0]!.arms.find((arm) => arm.id === "t1")!.features).toEqual(stale);
  });

  it("keeps a vetoed decision, pointed at the arm that was blocked", () => {
    // Informative rather than spoiled: drawing that arm there consumed a slot
    // and delivered nothing, and the reward records the consequence.
    const { rows } = assembleTrainingRows([
      decision({
        action: "none",
        techniqueId: "t9",
        candidates: [{ techniqueId: "t9", features: VECTOR() }],
      }),
    ]);
    expect(rows[0]!.chosenId).toBe("t9");
  });

  it("counts what it left out, by reason", () => {
    const good = decision();
    const results = assembleTrainingRows([
      good,
      // Not finished accruing — ordinary, not a bug.
      decision({ reward: null }),
      decision({ propensity: null }),
      // A state that is not a state.
      decision({ state: { vulnerability: "high" } }),
      // A vector with a string in it, which would otherwise reach the
      // arithmetic and produce NaN coefficients from an unrelated bad write.
      decision({
        action: "offer_technique",
        techniqueId: "t1",
        candidates: [{ techniqueId: "t1", features: [0.1, "x", 0.3] }],
      }),
      // A vector from a different feature specification.
      decision({
        action: "offer_technique",
        techniqueId: "t1",
        candidates: [{ techniqueId: "t1", features: [0.1, 0.2] }],
      }),
      // A decision naming a technique its own candidate list does not contain.
      decision({ action: "offer_technique", techniqueId: "ghost" }),
    ]);

    expect(results.rows).toHaveLength(1);
    expect(results.skipped).toEqual({
      incomplete: 2,
      state_unreadable: 1,
      features_unreadable: 1,
      spec_width_mismatch: 1,
      chosen_arm_missing: 1,
    });
    expect(countSkipped(results.skipped)).toBe(6);
  });

  it("passes the reward and propensity through untouched", () => {
    // Nothing here rescales, clamps or defaults either number. A propensity
    // adjusted in transit would silently reweight every row that depends on
    // it, and there is no downstream check that could notice.
    const { rows } = assembleTrainingRows([decision({ propensity: 0.07, reward: -0.15 })]);
    expect(rows[0]!.propensity).toBe(0.07);
    expect(rows[0]!.reward).toBe(-0.15);
  });
});
