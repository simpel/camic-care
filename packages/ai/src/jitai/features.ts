import type { DecisionState } from "./state";
import { UNMEASURED } from "./state";

/**
 * The feature map: φ(state, action).
 *
 * ## Why features and not arms
 *
 * A bandit with one arm per technique would need every technique to accumulate
 * its own evidence, and a newly authored one would start from nothing — a cold
 * start on every catalogue edit, in a catalogue of 26 techniques that a person
 * can add to in seconds from the admin. So the model is linear over *action
 * features* instead: retrieval score, effort, duration, tier, how far the
 * inferred intensity sits outside the technique's band, whether this person has
 * seen it before. A new technique inherits the model through its features and
 * is immediately rankable, and what is learned generalises — "short body-based
 * things land well late at night" is a statement about features, not about
 * Paced Breathing.
 *
 * ## Action centering
 *
 * Every action feature is multiplied by an `is_offer` indicator, and the state
 * features appear both alone (the baseline) and multiplied by that indicator
 * (the *contrast*). This is action centering, and it is what makes the
 * offer-versus-quiet comparison robust: the baseline block absorbs however
 * distressed or receptive the moment is, so the contrast block is left
 * estimating what *offering* changed rather than re-estimating the moment. A
 * model without it has to explain both with one set of coefficients, and a
 * misspecified baseline then leaks straight into the treatment effect — the
 * one quantity the whole system exists to estimate.
 *
 * ## The null arm is a real vector
 *
 * `none` gets the baseline block with the indicator at zero. It is not an
 * absence of features; saying nothing is an action with a reward, and it has to
 * be scoreable on the same footing as the alternatives.
 */

/** Bumped together with `FEATURE_SPEC_VERSION` in ./state.ts — a coefficient
 * means nothing if the vector it multiplies changed shape, so the two version
 * numbers are deliberately the same number and move together. */
export { FEATURE_SPEC_VERSION } from "./state";

/** The technique facts an arm is scored on. Narrowed to exactly what the
 * feature map reads, so the pure math stays testable without a catalogue row —
 * and so it is obvious at a glance that nothing here is text. */
export type ActionTechnique = {
  /** Retrieval score for this technique on this turn, 0-1. */
  score: number;
  effort: "micro" | "short" | "structured" | "course";
  durationMinutesMin: number;
  intensityMin: number;
  intensityMax: number;
  proactiveTier: "freely" | "with_context" | "on_request_only";
  /** Times this person has practised it before, capped downstream. */
  timesPracticed: number;
  /** Whether they have been offered it before and not taken it. */
  previouslyDeclined: boolean;
};

export type Action =
  | { kind: "none" }
  | { kind: "offer_generic" }
  | { kind: "offer_technique"; technique: ActionTechnique };

/** Arm identifiers for the two actions that are not a technique.
 *
 * They live here rather than beside the decision they are used in because a
 * stored decision is read back by things that must not reach a database — the
 * training assembler and the simulator both need to know which id means
 * "stayed quiet", and neither should have to import a server-only module to
 * find out. A technique arm uses the technique's own id, so these two names are
 * the only reserved values. */
export const NONE_ARM = "none";
export const GENERIC_ARM = "generic";

/** Names in a fixed order. The order *is* the vector layout: a stored
 * coefficient array is meaningless without it, so this array is the schema and
 * changing it is a spec-version bump. */
export const FEATURE_NAMES = [
  // Baseline block — the moment, regardless of what we do about it.
  "bias",
  "vulnerability",
  "vulnerabilityPeak",
  "vulnerabilityPersistence",
  "opportunity",
  "hourSin",
  "hourCos",
  "turnLength",
  "turnsInTopic",
  "turnsSinceOffer",
  "dosage",
  "acceptRate",
  "intakeOpen",
  "topScore",
  "candidateCount",
  // Offer indicator, and the contrast block: the same state features again,
  // active only when something is offered.
  "isOffer",
  "isOffer:vulnerability",
  "isOffer:vulnerabilityPeak",
  "isOffer:vulnerabilityPersistence",
  "isOffer:opportunity",
  "isOffer:hourSin",
  "isOffer:hourCos",
  "isOffer:turnLength",
  "isOffer:turnsInTopic",
  "isOffer:turnsSinceOffer",
  "isOffer:dosage",
  "isOffer:acceptRate",
  "isOffer:intakeOpen",
  // Action features. Zero on the null arm by construction, since they describe
  // a thing that is not being offered.
  "isGeneric",
  "actionScore",
  "actionEffort",
  "actionDurationMin",
  "actionIntensityMismatch",
  "actionTierRestricted",
  "actionFamiliarity",
  "actionPreviouslyDeclined",
] as const;

export type FeatureName = (typeof FEATURE_NAMES)[number];

export const FEATURE_COUNT = FEATURE_NAMES.length;

/** Effort as an ordered scale rather than one-hot: it *is* ordered, and four
 * indicator features would spend four coefficients learning that ordering back
 * from data we already have. */
const EFFORT_SCALE: Record<ActionTechnique["effort"], number> = {
  micro: 0,
  short: 1 / 3,
  structured: 2 / 3,
  course: 1,
};

/** Same reasoning: the tiers are ordered by how much context they need before
 * they are appropriate. */
const TIER_SCALE: Record<ActionTechnique["proactiveTier"], number> = {
  freely: 0,
  with_context: 0.5,
  on_request_only: 1,
};

/** Where a duration stops being informative. Anything over half an hour is
 * simply "long" as far as a decision about interrupting someone goes. */
const MAX_DURATION_MINUTES = 30;
/** Practice counts past this stop meaning anything different. */
const MAX_FAMILIARITY = 5;
/** How far outside a technique's intensity band the inferred intensity has to
 * fall for the mismatch feature to saturate. */
const INTENSITY_SPAN = 4;

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

/**
 * An unmeasured feature contributes zero.
 *
 * `-1` is the sentinel for "no measurement", and feeding it to a linear model
 * would have it act as a *negative measurement* — the coefficient would apply
 * with the wrong sign and a missing reading would push the score in a
 * definite direction. Zeroing it means the model falls back to the bias term
 * for that feature, which is the honest behaviour for an absence.
 */
function measured(value: number): number {
  return value === UNMEASURED ? 0 : value;
}

/**
 * How far the person's inferred distress sits outside this technique's band,
 * 0-1.
 *
 * A feature rather than the hand-set score penalty it replaces. The penalty
 * was capped at 0.08 precisely because nobody could justify a larger number —
 * which is the signature of a coefficient that should have been fitted. Now it
 * is one, and if the data says intensity mismatch barely matters, the fitted
 * weight will say so.
 */
export function intensityMismatch(
  technique: Pick<ActionTechnique, "intensityMin" | "intensityMax">,
  intensity: number | null,
): number {
  if (intensity === null) return 0;
  const distance =
    intensity < technique.intensityMin
      ? technique.intensityMin - intensity
      : intensity > technique.intensityMax
        ? intensity - technique.intensityMax
        : 0;
  return clamp01(distance / INTENSITY_SPAN);
}

export type FeatureInput = {
  state: DecisionState;
  action: Action;
  /** The model's read of how intense things are right now, 0-10, when it made
   * one. Null is the common case and contributes nothing. */
  intensity?: number | null;
};

/**
 * Builds the feature vector for one (state, action) pair.
 *
 * Returns a plain array in `FEATURE_NAMES` order. Deterministic and free of
 * I/O, which is what lets the null and generic arms be recomputed exactly from
 * a stored state months later — they read nothing from the catalogue, so
 * nothing about them can drift. Technique arms *do* read catalogue facets, which
 * is why those vectors are stored on `DecisionCandidate` rather than
 * recomputed.
 */
export function buildFeatures(input: FeatureInput): number[] {
  const { state, action } = input;
  const offering = action.kind !== "none";
  const indicator = offering ? 1 : 0;

  const baseline = [
    1, // bias
    measured(state.vulnerability),
    measured(state.vulnerabilityPeak),
    state.vulnerabilityPersistence,
    measured(state.opportunity),
    state.hourSin,
    state.hourCos,
    state.turnLength,
    state.turnsInTopic,
    state.turnsSinceOffer,
    state.dosage,
    measured(state.acceptRate),
    state.intakeOpen,
    measured(state.topScore),
    state.candidateCount,
  ];

  // The contrast block: the same state, active only when offering. `bias`,
  // `topScore` and `candidateCount` are deliberately absent here — `isOffer`
  // itself is the offer intercept, and the two retrieval features are already
  // represented on the action side by `actionScore`, so repeating them would be
  // two coefficients competing to explain one signal.
  //
  // A conditional rather than multiplying by the indicator: `0 * -0.2` is `-0`,
  // which is numerically identical to zero but not `Object.is`-identical to it,
  // and a stored feature vector full of negative zeros is a small trap for
  // anything that compares two vectors for equality.
  const whenOffering = (value: number) => (offering ? value : 0);
  const contrast = [
    indicator,
    whenOffering(measured(state.vulnerability)),
    whenOffering(measured(state.vulnerabilityPeak)),
    whenOffering(state.vulnerabilityPersistence),
    whenOffering(measured(state.opportunity)),
    whenOffering(state.hourSin),
    whenOffering(state.hourCos),
    whenOffering(state.turnLength),
    whenOffering(state.turnsInTopic),
    whenOffering(state.turnsSinceOffer),
    whenOffering(state.dosage),
    whenOffering(measured(state.acceptRate)),
    whenOffering(state.intakeOpen),
  ];

  const technique = action.kind === "offer_technique" ? action.technique : null;
  const actionFeatures = [
    action.kind === "offer_generic" ? 1 : 0,
    technique ? clamp01(technique.score) : 0,
    technique ? EFFORT_SCALE[technique.effort] : 0,
    technique ? clamp01(technique.durationMinutesMin / MAX_DURATION_MINUTES) : 0,
    technique ? intensityMismatch(technique, input.intensity ?? null) : 0,
    technique ? TIER_SCALE[technique.proactiveTier] : 0,
    technique ? clamp01(Math.min(technique.timesPracticed, MAX_FAMILIARITY) / MAX_FAMILIARITY) : 0,
    technique && technique.previouslyDeclined ? 1 : 0,
  ];

  const vector = [...baseline, ...contrast, ...actionFeatures];
  // Cheap, and it has already earned its keep: the vector layout is the
  // contract between this file and every stored coefficient array, so a
  // mismatch here is a silent misinterpretation of every weight rather than a
  // visible error.
  if (vector.length !== FEATURE_COUNT) {
    throw new Error(
      `feature vector length ${vector.length} does not match FEATURE_NAMES (${FEATURE_COUNT})`,
    );
  }
  return vector;
}

/** Pairs a vector with its names — for the admin view and for reading a fitted
 * model back without counting array positions by hand. */
export function labelFeatures(vector: number[]): Record<FeatureName, number> {
  const labelled = {} as Record<FeatureName, number>;
  FEATURE_NAMES.forEach((name, index) => {
    labelled[name] = vector[index] ?? 0;
  });
  return labelled;
}
