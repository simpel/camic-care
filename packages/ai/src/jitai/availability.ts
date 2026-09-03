import type { UnavailableReason } from "@repo/db";
import { slotsSpentToday, turnsSinceLastSlot, type PriorDecision } from "./state";

/**
 * Whether this moment is eligible for a decision at all.
 *
 * In the framework's terms this is *treatment availability*: randomization
 * happens only among available moments, and an unavailable one carries no
 * action and no propensity. Keeping it separate from the policy is the load
 * bearing part — these are the things no amount of learning is allowed to
 * override, so they are code, they are checked first, and none of them is a
 * number anyone tunes.
 *
 * ## What does *not* belong here
 *
 * "Is there something worth offering." That was the gate, and making it a hard
 * predicate on a continuous signal is exactly what prevented the system from
 * ever learning: it never observed the turns below its own bar, so it could
 * never find out whether it was set right. Relevance is a feature now. This
 * function only answers questions with categorical answers — are we in a
 * session, is this a crisis, can they afford it, have we already interrupted
 * them enough today.
 *
 * The order is deliberate: cheapest and most absolute first, so a crisis turn
 * never reaches a budget check and a session thread never reaches anything.
 */

export type AvailabilityInput = {
  /** Session threads are never decision points. A session *is* the
   * intervention; offering another one inside it is not a decision worth
   * having, and the thread has no tool to render an offer with anyway. */
  isSessionThread: boolean;
  /** Only a person's own turn is a decision point. */
  isUserTurn: boolean;
  /** A retried submit that has already been decided. Re-deciding it would put
   * two actions and two propensities against one outcome. */
  alreadyDecided: boolean;
  /** The crisis path owns the turn outright. Deliberately absolute rather than
   * a feature: a policy that could learn to offer a breathing exercise instead
   * of a hotline is a policy with the wrong action space, and no coefficient
   * should be able to express that. */
  crisisSignal: boolean;
  /** No credits means nothing downstream could run, so there is no decision to
   * make — and offering a session someone cannot open would be worse than
   * silence. */
  canUseLlm: boolean;
  /** They asked not to be offered things. */
  optedOut: boolean;
  /** Null when the config could not be read. Fails closed: guessing a limit
   * would either offer on no evidence or silently disable the feature, and
   * both are worse than one skipped turn. */
  config: {
    maxOffersPerDay: number;
    minTurnsBetweenOffers: number;
  } | null;
  priorDecisions: readonly PriorDecision[];
  now: Date;
};

export type AvailabilityResult =
  | { available: true }
  | { available: false; reason: UnavailableReason };

export function checkAvailability(input: AvailabilityInput): AvailabilityResult {
  if (input.isSessionThread) return { available: false, reason: "session_thread" };
  // Not a reason worth recording — a turn that is not a person speaking was
  // never a candidate for a decision — but the caller needs a definite answer,
  // and `duplicate_turn` is the nearest honest one for a turn that will not be
  // decided.
  if (!input.isUserTurn) return { available: false, reason: "duplicate_turn" };
  if (input.alreadyDecided) return { available: false, reason: "duplicate_turn" };
  if (input.crisisSignal) return { available: false, reason: "crisis" };
  if (!input.canUseLlm) return { available: false, reason: "no_credits" };
  if (input.optedOut) return { available: false, reason: "opted_out" };
  if (!input.config) return { available: false, reason: "policy_unavailable" };

  // The cost bound, and the only thing standing between an uninformative prior
  // and interrupting someone constantly. Counted from the same history read the
  // state assembler uses rather than by its own query — the predecessor had two
  // mechanisms inferring one fact and they disagreed.
  //
  // Counted in *slots*, not delivered offers: a draw the appropriateness check
  // blocked already cost a credited model call, and if that were free the
  // bound this whole ordering rests on would not hold. See `consumedSlot`.
  const startOfDay = new Date(input.now);
  startOfDay.setHours(0, 0, 0, 0);
  const todaysDecisions = input.priorDecisions.filter(
    (decision) => decision.createdAt >= startOfDay,
  );

  if (slotsSpentToday(input.priorDecisions, input.now) >= input.config.maxOffersPerDay) {
    return { available: false, reason: "dosage_ceiling" };
  }

  // Spacing, so a day's budget cannot be spent in three consecutive turns.
  //
  // Scoped to today, like the budget above. Counting across a sleep gap would
  // mean someone whose last turn yesterday happened to be an offer opens today
  // inside a cooldown — and "turns since" stops meaning anything across a
  // fourteen-hour break. The two guardrails then compose cleanly: the budget
  // says how many in a day, this says how bunched within it.
  if (turnsSinceLastSlot(todaysDecisions) < input.config.minTurnsBetweenOffers) {
    return { available: false, reason: "cooldown" };
  }

  return { available: true };
}
