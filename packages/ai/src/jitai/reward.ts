import { relief } from "@repo/db/constants";

/**
 * The proximal outcome: what this system is actually trying to maximise.
 *
 * ## Why this exists at all
 *
 * The subsystem this replaces had no outcome. It tuned two thresholds against
 * gate-clear rate and card-tap rate, which measure whether people *engage with
 * an offer* — not whether the offer helped. Those are different quantities, and
 * optimising the first is how a therapy app turns into a notification
 * business.
 *
 * ## The property that makes this a JITAI reward and not an engagement metric
 *
 * **Every term is observable when we stayed quiet.** That sounds obvious and it
 * is the whole design constraint. A conversion rate is only defined for turns
 * where an offer was made, so it can compare one offer against another but can
 * never compare offering against saying nothing — which is the decision we
 * actually make on every turn. Concretely: someone can start practice
 * unprompted (`started` without `offered`), the proximity term is computed from
 * an embedding we take on every main-thread turn regardless of what we did, and
 * `dismissed` is simply false when there was nothing to dismiss.
 *
 * ## Missing is not zero
 *
 * A component with no measurement contributes exactly 0 to the total *and* is
 * named in `unmeasured`. Those two facts together are what let a caller tell
 * "distress didn't move" (a measurement, worth learning from) apart from "we
 * never got a closing reading" (an absence, worth excluding). Silently folding
 * the second into the first is the same class of error as a probe failure
 * reporting a proximity of zero — which read as "maximally irrelevant" on every
 * turn during an outage and is documented in this repo as the worst bug this
 * feature has had.
 *
 * ## Versioning
 *
 * Weights are versioned and every stored outcome records the version it was
 * scored under. Changing a weight is a deploy plus a new entry in
 * `REWARD_WEIGHTS` — never an edit to an existing one, because rows already
 * scored under v1 must keep meaning what they meant when the policy trained on
 * them. Training reads one version at a time for the same reason.
 *
 * These weights are a considered first guess, not a measured optimum. The
 * simulator is what corrects them, and `proximityDrop` in particular is a proxy
 * with a stated kill condition: if it doesn't correlate with measured `relief`
 * on the rows that have both, the term comes out rather than being reweighted.
 */

export const CURRENT_REWARD_VERSION = 1;

export type RewardWeights = {
  /** They opened a practice session. */
  started: number;
  /** They finished it — worth more than starting, and the gap is deliberate:
   * a technique that gets abandoned halfway is a worse recommendation than one
   * that gets completed, even though both were tapped. */
  completed: number;
  /** Measured drop in distress across the session, normalised by the scale. The
   * largest single term that reflects benefit rather than compliance. */
  relief: number;
  /** Drop in how near the following turns sit to the distress side of the cue
   * index. Small on purpose — it is the only term available on every decision
   * point, which makes it load-bearing for comparability, but it is a proxy and
   * is weighted like one. */
  proximityDrop: number;
  /** Explicitly declined ("Not for me"). A cost, not a catastrophe: the card is
   * ignorable and a dismissal is honest feedback, so this is much smaller than
   * the benefit terms. */
  dismissed: number;
  /** Coefficient on dosage², charged only when an offer was actually made.
   * Quadratic because habituation is not linear — the fourth offer in a day
   * costs far more goodwill than the second. */
  burden: number;
};

/** A version-numbered table of weight sets.
 *
 * Its own type because `computeReward` takes one as a seam — see the parameter
 * for why. The indirection is the point: a reward is always scored under a
 * *named version*, never under loose weights handed in at the call site, so a
 * stored `rewardVersion` always describes how a row was scored. */
export type RewardWeightTable = Record<number, RewardWeights>;

/** Frozen per version. Add a new entry; never edit an existing one. */
export const REWARD_WEIGHTS: RewardWeightTable = {
  1: {
    started: 0.35,
    completed: 0.25,
    relief: 0.3,
    proximityDrop: 0.1,
    dismissed: -0.15,
    burden: -0.2,
  },
};

/** The scale `relief` is normalised against — the full width of the distress
 * scale, so a 10-point drop scores the whole term and a 2-point drop scores a
 * fifth of it. */
const RELIEF_SPAN = 10;

export type RewardInputs = {
  /** Whether an offer was delivered on this decision point. Independent of
   * `started`: the point of the null arm is that someone can practise without
   * being asked, and that has to be measurable. */
  offered: boolean;
  started: boolean;
  completed: boolean;
  dismissed: boolean;
  /** Distress at session open, 0-10 higher-is-worse. Null when unmeasured. */
  preDistress: number | null;
  /** Distress at session close. Null when the session was abandoned before the
   * closing question, or when it was asked and declined. */
  postDistress: number | null;
  /** Fall in vulnerability-side cue proximity across the outcome window,
   * already normalised to roughly 0-1 by the caller (it is a difference of two
   * cosine similarities). Negative means the following turns sat *closer* to
   * distress; that is a real signal and is kept. Null when the window held no
   * measurable turns — someone who closes the tab has no next turn, and that is
   * an absence rather than a lack of improvement. */
  proximityDrop: number | null;
  /** Recent offer load, normalised to 0-1 by the caller against the policy's
   * own ceiling. Normalised outside this module because the ceiling is
   * operational config and this file is pure arithmetic over a fixed scale. */
  dosage: number;
};

/**
 * The raw observations behind the two measured terms, before any clamping,
 * normalisation or weighting.
 *
 * Stored alongside the weighted contributions because the weighted ones cannot
 * answer the question the proximity term has a kill condition for. Recovering
 * `reliefPoints` from `terms.relief` means dividing by a weight and undoing a
 * clamp — arithmetic that silently changes meaning the day a weight version
 * moves, on exactly the rows a validation would want to compare across
 * versions. So the inputs are kept as inputs.
 *
 * Null means no measurement, the same distinction `unmeasured` records. Both
 * are here because they answer different questions: `unmeasured` says which
 * terms contributed zero without meaning zero, and this says what the numbers
 * actually were.
 */
export type RewardMeasurements = {
  /** Distress points removed across the session, `pre - post`. Signed and
   * unclamped: a technique that reliably makes things worse is the most
   * important thing this measurement could tell us. */
  reliefPoints: number | null;
  /** The proximity difference as the caller supplied it. */
  proximityDrop: number | null;
};

export type RewardTerms = {
  started: number;
  completed: number;
  relief: number;
  proximityDrop: number;
  dismissed: number;
  burden: number;
};

export type RewardBreakdown = {
  version: number;
  /** The scalar the policy trains on. */
  total: number;
  /** Each term's signed contribution, for auditability — a reward you cannot
   * decompose is a reward nobody will trust enough to change. */
  terms: RewardTerms;
  /** Components that had no measurement. These contributed 0, and saying so is
   * the point: it keeps "no change" and "no reading" distinguishable after the
   * fact. */
  unmeasured: Array<"relief" | "proximityDrop">;
  /** What the two measured components actually read, unweighted. See the type. */
  measurements: RewardMeasurements;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Four decimal places, matching the rounding convention the calibration job
 * uses, so a stored reward never reads as 0.30000000000000004. */
function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function computeReward(
  inputs: RewardInputs,
  version: number = CURRENT_REWARD_VERSION,
  /**
   * Where the weights for `version` are looked up. Defaults to the released
   * table, and every production call site omits it.
   *
   * The one caller that passes something else is the policy simulator, whose
   * entire job is to say what the *next* version's weights should be: it scores
   * a whole simulated cohort under a candidate set and reports how much true
   * welfare that policy ends up capturing. A seam rather than a `weights`
   * parameter, deliberately — a candidate weight set is a prospective version,
   * so it still arrives as a numbered entry in a table, and the invariant that
   * "a scored row names the version that scored it" survives. Same shape and
   * the same reasoning as the retrieval runner's `Embedder`.
   */
  table: RewardWeightTable = REWARD_WEIGHTS,
): RewardBreakdown {
  const weights = table[version];
  if (!weights) {
    // A row scored under a version this build doesn't know about is a
    // programming error, not a data problem: training filters by version, so
    // reaching here means two versions got mixed. Fail loudly rather than
    // scoring it under the current weights and quietly corrupting a batch.
    throw new Error(`Unknown reward version: ${version}`);
  }

  const unmeasured: RewardBreakdown["unmeasured"] = [];

  const reliefPoints = relief(inputs.preDistress, inputs.postDistress);
  if (reliefPoints === null) unmeasured.push("relief");
  if (inputs.proximityDrop === null) unmeasured.push("proximityDrop");

  // Clamped here rather than in `relief()` — deliberately, and documented
  // there: a technique that reliably makes things worse is the most important
  // thing this measurement could tell us, so the raw signal keeps its sign and
  // its magnitude, and only the bounded reward term clamps. The floor is -1 so
  // a bad session can spend the whole term, not merely fail to earn it.
  const reliefFraction =
    reliefPoints === null ? 0 : clamp(reliefPoints / RELIEF_SPAN, -1, 1);
  const proximityFraction =
    inputs.proximityDrop === null ? 0 : clamp(inputs.proximityDrop, -1, 1);

  const terms: RewardTerms = {
    started: inputs.started ? weights.started : 0,
    completed: inputs.completed ? weights.completed : 0,
    relief: weights.relief * reliefFraction,
    proximityDrop: weights.proximityDrop * proximityFraction,
    dismissed: inputs.dismissed ? weights.dismissed : 0,
    // Charged only when an offer was made. If burden were charged on every
    // decision point it would be a constant shift that cancels out of the
    // offer-versus-quiet contrast the policy is learning — present in the
    // numbers, absent from the decision. Charging it to the action is what
    // makes "don't offer again yet" something the policy can actually learn.
    burden: inputs.offered ? weights.burden * clamp(inputs.dosage, 0, 1) ** 2 : 0,
  };

  const total = Object.values(terms).reduce((sum, term) => sum + term, 0);

  return {
    version,
    total: round4(total),
    terms: {
      started: round4(terms.started),
      completed: round4(terms.completed),
      relief: round4(terms.relief),
      proximityDrop: round4(terms.proximityDrop),
      dismissed: round4(terms.dismissed),
      burden: round4(terms.burden),
    },
    unmeasured,
    measurements: { reliefPoints, proximityDrop: inputs.proximityDrop },
  };
}
