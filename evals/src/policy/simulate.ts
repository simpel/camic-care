import type { OfferOutcome, UnavailableReason } from "@repo/db";
import {
  GENERIC_ARM,
  NONE_ARM,
  accrueReward,
  assembleState,
  assembleTrainingRows,
  buildFeatures,
  checkAvailability,
  type Action,
  type DecisionState,
  type PriorDecision,
  type RewardWeightTable,
  type StoredDecision,
} from "@repo/ai/jitai/policy";
import { bernoulli, correlation, streamFor, type Rng } from "./rng";
import type { SimPolicy, SimArm } from "./policies";
import {
  drawOutcome,
  makeMoment,
  makePeople,
  nextDistress,
  optimalAction,
  toActionTechnique,
  type Moment,
  type Outcome,
  type Person,
  type SimAction,
  type WorldConfig,
} from "./world";

/**
 * One rollout: a cohort of people, a policy, and the decision loop that ships.
 *
 * This is the part that makes the simulator worth building rather than
 * reasoning about. The sequence below is the production one, module for module:
 *
 *   checkAvailability → assembleState → buildFeatures → policy draw → veto
 *   → the world responds → accrueReward → assembleTrainingRows
 *
 * Nothing is reimplemented. What the simulator supplies is the two ends the
 * product cannot: a world that generates moments and answers actions, and a
 * welfare function that says what actually happened to the person.
 *
 * ## What is deliberately simplified, and why each is safe
 *
 * - **No re-offer cooldown.** Production excludes recently-declined techniques
 *   from retrieval (`reofferCooldownDays`); here the `previouslyDeclined`
 *   feature carries the signal instead. Modelling both would let a
 *   catalogue-level exclusion do work the policy should be learning.
 * - **Nobody is ever inside a session, out of credits, or opted out.** Those
 *   availability branches are unit-tested and are constant with respect to the
 *   policy, so including them would add turns nothing decides rather than
 *   information.
 * - **The history is never truncated.** Production's `recentDecisions` reads a
 *   bounded window; a simulated run is a few dozen turns per person, well
 *   inside it, so the bound would never bind. Stated rather than imported, to
 *   keep this package free of Prisma.
 * - **No history-read failure.** `decide.ts` fails open on one, which is a
 *   database property rather than a policy property.
 */

/** How often the appropriateness check blocks a drawn offer.
 *
 * A fixed rate rather than a modelled classifier: the veto is a deterministic
 * function of things this world does not represent (what the last few turns
 * said), and inventing a fake one would produce a confident number about a
 * component the simulator cannot actually evaluate. What the rate *does* buy is
 * that the loop's most easily-broken subtlety gets exercised — a vetoed
 * decision drew a technique and delivered nothing, so it trains on the arm it
 * drew, earns the reward of silence, and spends a slot from the budget.
 *
 * Roughly the share seen in production when the check was asked a question it
 * could answer.
 */
const VETO_RATE = 0.08;

/** One simulated decision, with both halves: what the product recorded, and
 * what the world knows. */
export type SimDecisionRecord = {
  personIndex: number;
  profileId: string;
  threadId: string;
  at: Date;
  dayIndex: number;
  turnIndex: number;

  // ── As the product would have recorded it ──
  available: boolean;
  unavailableReason: UnavailableReason | null;
  state: DecisionState | null;
  /** The arm the policy drew — a technique id, or one of the two reserved
   * names. Null on an unavailable turn, where nothing was drawn. */
  drawnArm: string | null;
  deliveredAction: "none" | "offer_technique" | "offer_generic";
  techniqueId: string | null;
  propensity: number | null;
  vetoed: boolean;
  offerOutcome: OfferOutcome | null;
  candidateFeatures: { techniqueId: string; features: number[] }[];
  /** Filled by the accrual pass. */
  reward: number | null;
  /** The raw measurements the proxy-validation reads: relief in distress
   * points, and the proximity difference, on the decisions that have both. */
  reliefPoints: number | null;
  proximityDrop: number | null;

  // ── As the world knows it ──
  outcome: Outcome;
  /** Expected welfare of the action a system reading the latents would have
   * taken here. A per-turn reference, not a bound — see `optimalAction`. */
  optimalWelfare: number;
  optimalOffers: boolean;
  chosenOffers: boolean;
};

export type RolloutMetrics = {
  policyId: string;
  policyLabel: string;
  turns: number;
  availableTurns: number;
  offersDelivered: number;
  vetoes: number;
  /** The world's own accounting, summed over every turn and divided by turns.
   * The number the comparison turns on. */
  welfarePerTurn: number;
  /** `computeReward`'s mean over the decisions that matured. What the policy
   * is actually maximising. */
  rewardPerDecision: number | null;
  /** Fraction of available turns where the policy's offer/stay-quiet call
   * matched the myopic optimum. The most direct reading of "did it find the
   * known-correct answer". */
  offerAgreement: number | null;
  /** Correlation between the measured reward and the world's welfare, across
   * matured decisions. Not a property of the policy — a property of the reward
   * weights, reported here because this is where both numbers exist. */
  rewardWelfareCorrelation: number | null;
};

export type RolloutResult = {
  decisions: SimDecisionRecord[];
  /** Rows the learner can read. Empty for a deterministic policy, whose logged
   * propensities of 1 and 0 no estimator can recover anything from. */
  training: StoredDecision[];
  metrics: RolloutMetrics;
};

export type RolloutInput = {
  config: WorldConfig;
  policy: SimPolicy;
  /** Base seed. Two policies given the same seed face the same people and the
   * same exogenous shocks — see `rng.ts`. */
  seed: number;
  /** Passed through to `accrueReward`. Omit for the released weights. */
  weightTable?: RewardWeightTable;
};

/** The two reserved arm ids, plus a technique's own id. Kept as one mapping so
 * the arm order the policy sees and the index the oracle names cannot drift. */
function assembleArms(
  state: DecisionState,
  moment: Moment,
  practiceCounts: Map<string, number>,
  declined: Set<string>,
): SimArm[] {
  const none: Action = { kind: "none" };
  const generic: Action = { kind: "offer_generic" };
  const arms: SimArm[] = [
    { id: NONE_ARM, features: buildFeatures({ state, action: none }), kind: "none", score: 0 },
    {
      id: GENERIC_ARM,
      features: buildFeatures({ state, action: generic }),
      kind: "generic",
      score: 0,
    },
  ];
  for (const candidate of moment.candidates) {
    const id = candidate.technique.id;
    const action: Action = {
      kind: "offer_technique",
      technique: toActionTechnique(
        candidate,
        practiceCounts.get(id) ?? 0,
        declined.has(id),
      ),
    };
    arms.push({
      id,
      features: buildFeatures({ state, action }),
      kind: "technique",
      score: candidate.score,
    });
  }
  return arms;
}

/** Arm index for an action the world named. The two reserved arms are first,
 * in the order `assembleArms` writes them. */
function armIndexFor(action: SimAction): number {
  if (action.kind === "none") return 0;
  if (action.kind === "generic") return 1;
  return 2 + action.candidateIndex;
}

/** And back again, so the drawn arm can be handed to the response model. */
function actionForArmIndex(index: number): SimAction {
  if (index <= 0) return { kind: "none" };
  if (index === 1) return { kind: "generic" };
  return { kind: "technique", candidateIndex: index - 2 };
}

/** Production's window, restated. Both bounds, whichever closes first —
 * matching `REWARD_WINDOW_MS`/`REWARD_WINDOW_TURNS`. Restated rather than
 * imported so this package stays free of `@repo/db`'s runtime. */
const REWARD_WINDOW_MS = 48 * 60 * 60 * 1000;
const REWARD_WINDOW_TURNS = 20;

export function rollout(input: RolloutInput): RolloutResult {
  const { config, policy, seed } = input;
  const people = makePeople(config, (index) => streamFor(seed, 0, index));
  const decisions: SimDecisionRecord[] = [];

  people.forEach((person, personIndex) => {
    simulatePerson({ person, personIndex, input, into: decisions });
  });

  accrue(decisions, input.weightTable);

  return {
    decisions,
    training: policy.loggable ? toTrainingRows(decisions) : [],
    metrics: summarise(policy, decisions),
  };
}

function simulatePerson(args: {
  person: Person;
  personIndex: number;
  input: RolloutInput;
  into: SimDecisionRecord[];
}): void {
  const { person, personIndex, input, into } = args;
  const { config, policy, seed } = input;

  // Newest first, exactly as `recentDecisions` returns them — `assembleState`
  // and `turnsSinceLastSlot` both read the order as meaningful.
  const priorDecisions: PriorDecision[] = [];
  const practiceCounts = new Map<string, number>();
  const declined = new Set<string>();
  let distress = person.baselineDistress;

  for (let dayIndex = 0; dayIndex < config.days; dayIndex += 1) {
    for (let turnIndex = 0; turnIndex < config.turnsPerDay; turnIndex += 1) {
      // Four streams, addressed by position. The world's and the outcome's are
      // shared across policies, so the same action in the same moment gets the
      // same answer; the policy's own randomness is its own stream, since two
      // policies consume different amounts of it.
      const worldRng = streamFor(seed, 1, personIndex, dayIndex, turnIndex);
      const outcomeRng = streamFor(seed, 2, personIndex, dayIndex, turnIndex);
      const policyRng = streamFor(seed, 3, personIndex, dayIndex, turnIndex);
      const vetoRng = streamFor(seed, 4, personIndex, dayIndex, turnIndex);

      const moment = makeMoment({
        person,
        config,
        dayIndex,
        turnIndex,
        distress,
        rng: worldRng,
      });

      const record = decide({
        person,
        personIndex,
        moment,
        config,
        policy,
        priorDecisions,
        practiceCounts,
        declined,
        policyRng,
        vetoRng,
        outcomeRng,
      });
      into.push(record);

      // The policy's effect on the world. Drawn from the outcome stream, so it
      // is shared; applied to a distress level that is not, because that is
      // precisely what an intervention changes.
      distress = nextDistress({
        person,
        current: distress,
        reliefPoints: record.outcome.reliefPoints,
        shock: streamFor(seed, 5, personIndex, dayIndex, turnIndex)() * 2 - 1,
      });

      // Bookkeeping the next turn's features read.
      if (record.deliveredAction !== "none" && record.techniqueId) {
        if (record.outcome.started) {
          practiceCounts.set(
            record.techniqueId,
            (practiceCounts.get(record.techniqueId) ?? 0) + 1,
          );
        } else {
          declined.add(record.techniqueId);
        }
      }

      priorDecisions.unshift({
        createdAt: record.at,
        threadId: record.threadId,
        action: record.deliveredAction,
        vetoed: record.vetoed,
        // Null on an unavailable turn, matching what `recordDecision` writes —
        // and what the accrual then treats as a decision it cannot score.
        state: record.state,
        offerOutcome: record.offerOutcome,
      });
    }
  }
}

/** One decision, availability through outcome. */
function decide(args: {
  person: Person;
  personIndex: number;
  moment: Moment;
  config: WorldConfig;
  policy: SimPolicy;
  priorDecisions: PriorDecision[];
  practiceCounts: Map<string, number>;
  declined: Set<string>;
  policyRng: Rng;
  vetoRng: Rng;
  outcomeRng: Rng;
}): SimDecisionRecord {
  const { person, personIndex, moment, config, policy } = args;

  const base = {
    personIndex,
    profileId: person.id,
    threadId: person.threadId,
    at: moment.at,
    dayIndex: moment.dayIndex,
    turnIndex: moment.turnIndex,
    reward: null,
    reliefPoints: null,
    proximityDrop: null,
  };

  const availability = checkAvailability({
    isSessionThread: false,
    isUserTurn: true,
    alreadyDecided: false,
    crisisSignal: moment.crisis,
    canUseLlm: true,
    optedOut: false,
    config,
    priorDecisions: args.priorDecisions,
    now: moment.at,
  });

  if (!availability.available) {
    // The person is still there. Whatever they would have done unprompted, they
    // still do — which is why an unavailable turn is not a gap in the welfare
    // accounting, only a gap in the training data.
    const outcome = drawOutcome(person, moment, { kind: "none" }, 0, args.outcomeRng);
    return {
      ...base,
      available: false,
      unavailableReason: availability.reason,
      state: null,
      drawnArm: null,
      deliveredAction: "none",
      techniqueId: null,
      propensity: null,
      vetoed: false,
      offerOutcome: null,
      candidateFeatures: [],
      outcome,
      optimalWelfare: outcome.welfare,
      optimalOffers: false,
      chosenOffers: false,
    };
  }

  const state = assembleState({
    proximity: { vulnerability: moment.vulnerability, opportunity: null },
    topScore: moment.candidates[0]?.score ?? null,
    candidateCount: moment.candidates.length,
    turnLength: moment.turnLengthChars,
    turnsInTopic: moment.turnIndex + 1,
    intakeOpen: moment.intakeOpen,
    priorDecisions: args.priorDecisions,
    threadId: person.threadId,
    // One topic per day. A day boundary is the one place a conversation
    // reliably restarts, and the alternative — a modelled topic detector —
    // would be simulating a component rather than exercising one.
    topicBoundaryAt: moment.dayStartedAt,
    dosageHalfLifeTurns: config.dosageHalfLifeTurns,
    maxOffersPerDay: config.maxOffersPerDay,
    now: moment.at,
  });

  const arms = assembleArms(state, moment, args.practiceCounts, args.declined);
  const optimal = optimalAction(person, moment, state.dosage);
  const choice = policy.choose(arms, args.policyRng, armIndexFor(optimal.action));
  const drawn = arms[choice.index]!;
  const drawnAction = actionForArmIndex(choice.index);

  // The appropriateness check: after the draw, only when something is about to
  // be offered, and it spends the slot either way.
  const vetoed = drawn.kind !== "none" && bernoulli(args.vetoRng, VETO_RATE);
  const deliveredAction = vetoed
    ? ("none" as const)
    : drawn.kind === "none"
      ? ("none" as const)
      : drawn.kind === "generic"
        ? ("offer_generic" as const)
        : ("offer_technique" as const);

  const outcome = drawOutcome(
    person,
    moment,
    // What the *person* met. A vetoed offer delivered nothing, so the world
    // answers the null action — while the row still records the arm drawn.
    vetoed ? { kind: "none" } : drawnAction,
    state.dosage,
    args.outcomeRng,
  );

  const offerOutcome: OfferOutcome | null =
    deliveredAction === "none"
      ? null
      : outcome.started
        ? deliveredAction === "offer_generic"
          ? "started_generic"
          : "started"
        : outcome.dismissed
          ? "dismissed"
          : "ignored";

  return {
    ...base,
    available: true,
    unavailableReason: null,
    state,
    drawnArm: drawn.id,
    deliveredAction,
    // Names the arm whenever a technique was involved at all — offered, or
    // blocked. `drawnArmId` reads this back the same way.
    techniqueId: drawn.kind === "technique" ? drawn.id : null,
    propensity: choice.propensity,
    vetoed,
    offerOutcome,
    candidateFeatures: arms
      .filter((arm) => arm.kind === "technique")
      .map((arm) => ({ techniqueId: arm.id, features: arm.features })),
    outcome,
    optimalWelfare: optimal.welfare,
    optimalOffers: optimal.action.kind !== "none",
    chosenOffers: drawn.kind !== "none",
  };
}

/**
 * The accrual pass: closes each decision's outcome window and scores it.
 *
 * A second pass because it has to be. `proximityDrop` compares this turn's
 * vulnerability against the best of the turns *after* it, so it cannot be
 * computed while the trajectory is still being generated — which is exactly
 * why production computes it in a nightly cron rather than at decision time.
 */
function accrue(decisions: SimDecisionRecord[], weightTable?: RewardWeightTable): void {
  const byThread = new Map<string, SimDecisionRecord[]>();
  for (const decision of decisions) {
    const list = byThread.get(decision.threadId);
    if (list) list.push(decision);
    else byThread.set(decision.threadId, [decision]);
  }

  for (const thread of byThread.values()) {
    thread.forEach((decision, index) => {
      if (!decision.available || !decision.state) return;

      // The *lowest* vulnerability reading among the following turns inside the
      // window — the nearest the conversation got to settling. `Math.min`,
      // matching `reward-accrual`'s route exactly: this mirror was written with
      // `Math.max` first, which is the opposite reading, and the simulator duly
      // reported the proxy correlating half as well with measured relief as it
      // actually does. A mirror that is subtly not the thing it mirrors is the
      // most dangerous kind of bug this package can have, since its output
      // looks like a finding about production.
      //
      // Reads stored state, as the cron does, so an unavailable turn
      // contributes nothing — its state was never written.
      let after: number | null = null;
      for (let i = index + 1; i < thread.length; i += 1) {
        const later = thread[i]!;
        if (i - index > REWARD_WINDOW_TURNS) break;
        if (later.at.getTime() - decision.at.getTime() > REWARD_WINDOW_MS) break;
        const value = later.state?.vulnerability;
        if (value === undefined || value === null || value < 0) continue;
        after = after === null ? value : Math.min(after, value);
      }

      const atDecision =
        decision.state.vulnerability < 0 ? null : decision.state.vulnerability;

      const result = accrueReward(
        {
          action: decision.deliveredAction,
          offerOutcome: decision.offerOutcome,
          sessionCompleted: decision.outcome.completed,
          preDistress: decision.outcome.preDistress,
          postDistress: decision.outcome.postDistress,
          vulnerabilityAtDecision: atDecision,
          vulnerabilityAfter: after,
          dosage: decision.state.dosage,
          // On the null arm — including a vetoed one — practice happened
          // without being asked, and that is what makes staying quiet
          // scoreable at all.
          practisedUnprompted:
            decision.deliveredAction === "none" && decision.outcome.started,
        },
        { stateAvailable: true, weightTable },
      );

      if (result.status !== "mature") return;
      decision.reward = result.reward.total;
      decision.proximityDrop =
        atDecision === null || after === null ? null : atDecision - after;
      decision.reliefPoints =
        decision.outcome.preDistress === null || decision.outcome.postDistress === null
          ? null
          : decision.outcome.preDistress - decision.outcome.postDistress;
    });
  }
}

/** Stored decisions, in the shape `assembleTrainingRows` reads. Only the rows
 * a learner may see: available, matured, and drawn under a known probability. */
export function toTrainingRows(decisions: SimDecisionRecord[]): StoredDecision[] {
  return decisions
    .filter((decision) => decision.available && decision.reward !== null)
    .map((decision, index) => ({
      id: `d-${index}`,
      profileId: decision.profileId,
      action: decision.deliveredAction,
      techniqueId: decision.techniqueId,
      propensity: decision.propensity,
      state: decision.state,
      reward: decision.reward,
      candidates: decision.candidateFeatures.map((candidate) => ({
        techniqueId: candidate.techniqueId,
        features: candidate.features,
      })),
    }));
}

/** Runs the production assembler over a rollout, so a caller can see what it
 * dropped as well as what it kept. A nonzero skip count is a genuine finding:
 * it means the simulator built a row production would have thrown away. */
export function assembleFromRollout(decisions: SimDecisionRecord[]) {
  return assembleTrainingRows(toTrainingRows(decisions));
}

function summarise(policy: SimPolicy, decisions: SimDecisionRecord[]): RolloutMetrics {
  const turns = decisions.length;
  const available = decisions.filter((decision) => decision.available);
  const matured = decisions.filter((decision) => decision.reward !== null);

  const welfare = decisions.reduce((sum, decision) => sum + decision.outcome.welfare, 0);
  const rewardTotal = matured.reduce((sum, decision) => sum + (decision.reward ?? 0), 0);
  const agreed = available.filter(
    (decision) => decision.chosenOffers === decision.optimalOffers,
  ).length;

  return {
    policyId: policy.id,
    policyLabel: policy.label,
    turns,
    availableTurns: available.length,
    offersDelivered: decisions.filter((decision) => decision.deliveredAction !== "none")
      .length,
    vetoes: decisions.filter((decision) => decision.vetoed).length,
    welfarePerTurn: turns > 0 ? welfare / turns : 0,
    rewardPerDecision: matured.length > 0 ? rewardTotal / matured.length : null,
    offerAgreement: available.length > 0 ? agreed / available.length : null,
    rewardWelfareCorrelation: correlation(
      matured.map((decision) => decision.reward ?? 0),
      matured.map((decision) => decision.outcome.welfare),
    ),
  };
}

/** Per-person welfare, for a paired comparison between two policies over the
 * same cohort. Pairing at the person level is as tight as it can honestly get:
 * a policy that helps somebody genuinely leaves them somewhere else on the next
 * turn, so the turns themselves cannot be paired. */
export function welfareByPerson(decisions: SimDecisionRecord[]): Map<number, number> {
  const totals = new Map<number, number>();
  for (const decision of decisions) {
    totals.set(
      decision.personIndex,
      (totals.get(decision.personIndex) ?? 0) + decision.outcome.welfare,
    );
  }
  return totals;
}
