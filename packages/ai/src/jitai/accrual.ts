import {
  computeReward,
  CURRENT_REWARD_VERSION,
  type RewardBreakdown,
  type RewardWeightTable,
} from "./reward";
import { relief } from "@repo/db/constants";

/**
 * Turning a closed decision window into a reward.
 *
 * Pure, and separated from the cron for the same reason the calibration job's
 * guardrails are: this is the arithmetic that decides what the policy learns,
 * and it should be readable and testable without a database, a clock or a
 * catalogue. It sits beside `reward.ts` rather than beside the cron because it
 * has two callers that must agree exactly: the accrual job, and the simulator
 * in `evals/src/policy/`, whose whole claim is that it runs the loop that
 * ships. A second copy of "practice counts however it happened" would be a
 * simulator calibrating a reward nobody accrues.
 *
 * The window itself has already closed by the time anything here runs — see
 * `REWARD_WINDOW_MS`/`REWARD_WINDOW_TURNS`. What is left is assembling the
 * observations into the shape the reward function takes, and deciding when an
 * observation is missing rather than zero.
 */

/** Everything observed about one decision after its window closed. */
export type AccrualObservations = {
  action: "none" | "offer_technique" | "offer_generic";
  /** What became of the offer, when there was one. Null on the null arm — and
   * `pending` should never reach here, because the retention sweep resolves an
   * unanswered offer to `ignored` before its window is this old. */
  offerOutcome: "pending" | "started" | "started_generic" | "dismissed" | "ignored" | null;
  /** Whether the session an accepted offer opened was seen through. */
  sessionCompleted: boolean;
  /** The pre/post readings from that session, when they were given. */
  preDistress: number | null;
  postDistress: number | null;
  /** Vulnerability proximity on this decision's own turn, and the best of the
   * turns inside the window that followed. Both from the stored state vectors,
   * so this costs no embedding. */
  vulnerabilityAtDecision: number | null;
  vulnerabilityAfter: number | null;
  /** Recent offer load at the time of the decision, from its state vector. */
  dosage: number;
  /** Whether someone practised anything at all in the window, prompted or not.
   * This is what makes the null arm scoreable: a person who reaches for a
   * technique unprompted is the quiet arm earning reward. */
  practisedUnprompted: boolean;
};

export type AccrualResult =
  | { status: "mature"; reward: RewardBreakdown }
  /** Deliberately excluded rather than scored. Kept as a row so the exclusion
   * itself is countable — a training set quietly missing a tenth of its
   * decisions is worse than one that says so. */
  | { status: "void"; reason: string };

/**
 * Scores one decision, or declines to.
 *
 * The two void cases are both about not fabricating an observation:
 *
 * - An offer still `pending` at this age means the retention sweep has not run,
 *   so its outcome is genuinely unknown. Reading that as "ignored" would put a
 *   sweep failure into the training data as a person's disinterest.
 * - A decision whose state vector has been cleared by the retention cron cannot
 *   contribute a proximity term, and more importantly cannot be re-featurised
 *   for training at all, so scoring it would produce a reward attached to no
 *   usable input.
 */
export function accrueReward(
  observations: AccrualObservations,
  options: {
    stateAvailable: boolean;
    rewardVersion?: number;
    /** Passed straight through to `computeReward`. Omitted by the cron and by
     * everything else in production; see that parameter for the one caller. */
    weightTable?: RewardWeightTable;
  },
): AccrualResult {
  if (!options.stateAvailable) {
    return { status: "void", reason: "state cleared by retention before accrual" };
  }
  if (observations.offerOutcome === "pending") {
    return { status: "void", reason: "offer outcome still unresolved" };
  }

  const offered = observations.action !== "none";
  const started =
    observations.offerOutcome === "started" || observations.offerOutcome === "started_generic";

  const reward = computeReward(
    {
      offered,
      // Practice counts however it happened. On the quiet arm that is the
      // whole point: the reward has to be able to say "they were fine, and
      // they got there without us", or offering and staying silent are not
      // comparable and the policy can only learn to interrupt.
      started: started || observations.practisedUnprompted,
      completed: observations.sessionCompleted,
      dismissed: observations.offerOutcome === "dismissed",
      preDistress: observations.preDistress,
      postDistress: observations.postDistress,
      proximityDrop: proximityDrop(observations),
      dosage: observations.dosage,
    },
    options.rewardVersion ?? CURRENT_REWARD_VERSION,
    options.weightTable,
  );

  return { status: "mature", reward };
}

/**
 * How far the conversation moved away from the distress side of the cue index
 * across the window.
 *
 * The free proxy, and the only reward term available on every decision — which
 * is what makes the arms comparable at all. It costs nothing: both numbers are
 * already in stored state vectors, taken from an embedding the turn paid for
 * anyway.
 *
 * **Null when either end is unmeasured, never zero.** Someone who closes the
 * tab has no following turns, and reading that as "no improvement" would score
 * leaving as a mildly bad outcome rather than as an absence of evidence.
 *
 * Stated plainly because it matters: this is a *proxy*. It has a kill
 * condition — correlate it against measured `relief` on the decisions that have
 * both, and if the correlation is null the term comes out rather than being
 * reweighted. A proxy nobody ever checks is how a system ends up optimising
 * something adjacent to what it meant.
 */
export function proximityDrop(observations: AccrualObservations): number | null {
  const before = observations.vulnerabilityAtDecision;
  const after = observations.vulnerabilityAfter;
  if (before === null || after === null) return null;
  return before - after;
}

/** Re-exported so a caller reading pre/post out of the database does not reach
 * for its own subtraction. The direction hazard is documented once, on
 * `relief` itself. */
export { relief };
