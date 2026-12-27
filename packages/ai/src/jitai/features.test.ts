import { describe, expect, it } from "vitest";
import {
  buildFeatures,
  FEATURE_COUNT,
  FEATURE_NAMES,
  intensityMismatch,
  labelFeatures,
  type ActionTechnique,
} from "./features";
import { DecisionStateSchema, UNMEASURED, type DecisionState } from "./state";

function state(overrides: Partial<DecisionState> = {}): DecisionState {
  return DecisionStateSchema.parse({
    vulnerability: 0.4,
    vulnerabilityPeak: 0.5,
    vulnerabilityPersistence: 0.6,
    opportunity: 0.1,
    hourSin: 0.3,
    hourCos: -0.2,
    turnLength: 0.5,
    turnsInTopic: 0.2,
    turnsSinceOffer: 0.8,
    dosage: 0.25,
    acceptRate: 0.5,
    intakeOpen: 0,
    topScore: 0.55,
    candidateCount: 0.3,
    ...overrides,
  });
}

const technique: ActionTechnique = {
  score: 0.6,
  effort: "short",
  durationMinutesMin: 5,
  intensityMin: 3,
  intensityMax: 7,
  proactiveTier: "freely",
  timesPracticed: 1,
  previouslyDeclined: false,
};

describe("buildFeatures", () => {
  it("produces a vector matching the declared layout", () => {
    // The layout *is* the contract with every stored coefficient array: a
    // length mismatch is a silent misinterpretation of every weight.
    for (const action of [
      { kind: "none" } as const,
      { kind: "offer_generic" } as const,
      { kind: "offer_technique", technique } as const,
    ]) {
      expect(buildFeatures({ state: state(), action })).toHaveLength(FEATURE_COUNT);
    }
    expect(FEATURE_NAMES).toHaveLength(FEATURE_COUNT);
  });

  it("gives the null arm a real vector, not an empty one", () => {
    // Saying nothing is an action with a reward, so it has to be scoreable on
    // the same footing as the alternatives.
    const features = labelFeatures(buildFeatures({ state: state(), action: { kind: "none" } }));
    expect(features.bias).toBe(1);
    expect(features.vulnerability).toBeCloseTo(0.4, 9);
  });

  it("zeroes the whole contrast block on the null arm", () => {
    // This is action centering: the baseline absorbs how the moment looks, so
    // the contrast block is left estimating what *offering* changed rather
    // than re-estimating the moment.
    const features = labelFeatures(buildFeatures({ state: state(), action: { kind: "none" } }));
    for (const name of FEATURE_NAMES.filter((n) => n.startsWith("isOffer"))) {
      expect(features[name]).toBe(0);
    }
  });

  it("activates the contrast block on an offer, mirroring the baseline", () => {
    const features = labelFeatures(
      buildFeatures({ state: state(), action: { kind: "offer_technique", technique } }),
    );
    expect(features.isOffer).toBe(1);
    expect(features["isOffer:vulnerability"]).toBeCloseTo(features.vulnerability, 9);
    expect(features["isOffer:dosage"]).toBeCloseTo(features.dosage, 9);
  });

  it("keeps action features at zero for arms that offer no technique", () => {
    const none = labelFeatures(buildFeatures({ state: state(), action: { kind: "none" } }));
    const generic = labelFeatures(
      buildFeatures({ state: state(), action: { kind: "offer_generic" } }),
    );
    for (const features of [none, generic]) {
      expect(features.actionScore).toBe(0);
      expect(features.actionEffort).toBe(0);
      expect(features.actionTierRestricted).toBe(0);
    }
    // The generic arm is still distinguishable from silence.
    expect(generic.isGeneric).toBe(1);
    expect(none.isGeneric).toBe(0);
  });

  it("contributes nothing for an unmeasured feature", () => {
    // -1 fed to a linear model would act as a *negative* measurement: the
    // coefficient applies with the wrong sign, so an absent reading would push
    // the score in a definite direction rather than fall back to the bias.
    const features = labelFeatures(
      buildFeatures({
        state: state({ vulnerability: UNMEASURED, acceptRate: UNMEASURED, topScore: UNMEASURED }),
        action: { kind: "none" },
      }),
    );
    expect(features.vulnerability).toBe(0);
    expect(features.acceptRate).toBe(0);
    expect(features.topScore).toBe(0);
  });

  it("scales effort and tier as ordered quantities", () => {
    const micro = labelFeatures(
      buildFeatures({
        state: state(),
        action: { kind: "offer_technique", technique: { ...technique, effort: "micro" } },
      }),
    );
    const course = labelFeatures(
      buildFeatures({
        state: state(),
        action: { kind: "offer_technique", technique: { ...technique, effort: "course" } },
      }),
    );
    expect(micro.actionEffort).toBeLessThan(course.actionEffort);

    const freely = labelFeatures(
      buildFeatures({
        state: state(),
        action: { kind: "offer_technique", technique: { ...technique, proactiveTier: "freely" } },
      }),
    );
    const onRequest = labelFeatures(
      buildFeatures({
        state: state(),
        action: {
          kind: "offer_technique",
          technique: { ...technique, proactiveTier: "on_request_only" },
        },
      }),
    );
    expect(freely.actionTierRestricted).toBeLessThan(onRequest.actionTierRestricted);
  });

  it("is deterministic for a given state and action", () => {
    // What makes the null and generic arms exactly recomputable from a stored
    // state months later — they read nothing from the catalogue, so nothing
    // about them can drift.
    const a = buildFeatures({ state: state(), action: { kind: "none" } });
    const b = buildFeatures({ state: state(), action: { kind: "none" } });
    expect(a).toEqual(b);
  });

  it("keeps every feature finite and bounded", () => {
    const features = buildFeatures({
      state: state(),
      action: {
        kind: "offer_technique",
        technique: { ...technique, durationMinutesMin: 9999, timesPracticed: 9999 },
      },
      intensity: 10,
    });
    for (const value of features) {
      expect(Number.isFinite(value)).toBe(true);
      expect(Math.abs(value)).toBeLessThanOrEqual(1);
    }
  });
});

describe("intensityMismatch", () => {
  it("is zero inside the band", () => {
    expect(intensityMismatch({ intensityMin: 3, intensityMax: 7 }, 5)).toBe(0);
  });

  it("grows with distance outside the band, in both directions", () => {
    const below = intensityMismatch({ intensityMin: 5, intensityMax: 8 }, 3);
    const wellBelow = intensityMismatch({ intensityMin: 5, intensityMax: 8 }, 1);
    expect(below).toBeGreaterThan(0);
    expect(wellBelow).toBeGreaterThan(below);
    expect(intensityMismatch({ intensityMin: 0, intensityMax: 4 }, 9)).toBeGreaterThan(0);
  });

  it("contributes nothing when no intensity was inferred", () => {
    // The common case: the model made no read, which is not the same as a read
    // of zero — that would look like someone entirely untroubled.
    expect(intensityMismatch({ intensityMin: 8, intensityMax: 10 }, null)).toBe(0);
  });

  it("saturates rather than growing without bound", () => {
    expect(intensityMismatch({ intensityMin: 9, intensityMax: 10 }, 0)).toBeLessThanOrEqual(1);
  });
});
