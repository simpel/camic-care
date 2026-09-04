import type { ActionTechnique } from "@repo/ai/jitai/policy";
import { bernoulli, clamp, clamp01, normal, uniform, type Rng } from "./rng";

/**
 * A scripted world where the right answer is known.
 *
 * ## Why this exists
 *
 * Every piece of the decision layer is unit-tested against numbers: the clip
 * converges, the folds split by person, the promotion rule refuses in the right
 * order. None of that answers the question the whole subsystem turns on —
 * *does maximising this reward actually help anybody?* The reward weights are a
 * considered first guess, and the promotion floors are round numbers chosen
 * because they sounded conservative. Neither can be checked against production
 * data, because a system whose learner is switched off produces no evidence
 * about its learner.
 *
 * So: a world with latent variables we can see and the policy cannot, a
 * response model that turns an action into an outcome, and a welfare function
 * that says what actually happened to the person. Then the loop that ships —
 * `checkAvailability`, `assembleState`, `buildFeatures`, `sampleAction`,
 * `accrueReward`, `assembleTrainingRows`, `fitAndEvaluate`, `decidePromotion` —
 * runs inside it, and we can ask whether it finds the answer we already know.
 *
 * ## The two scales, which are deliberately not the same scale
 *
 * - **Welfare** is the world's own truth: distress actually removed, less the
 *   cost of having interrupted somebody who did not want it. Nothing in the
 *   product can observe it.
 * - **Reward** is `computeReward` over what the product *can* observe — taps,
 *   completions, a pair of self-reported numbers, a proximity difference.
 *
 * Keeping them separate is the entire point. If they were the same function the
 * simulator could only ever confirm that a bandit maximises its own objective,
 * which is arithmetic, not evidence. Because they differ, the gap between them
 * is measurable, and that gap is what `sweeps.ts` reads to say whether the
 * weights are pointed at the right thing.
 *
 * ## Where this world is honest, and where it is a caricature
 *
 * Honest: relief is proportional to how much distress there was to relieve, so
 * nothing can be gained by intervening on someone who is fine. Receptivity is
 * only partially observable — it leaks through turn length and hour of day, and
 * the policy has to infer the rest, which is the actual difficulty of the real
 * problem. Offering costs something even when it lands.
 *
 * A caricature: the response is a handful of products of linear terms, people
 * do not change over the run, and there is no notion of a person learning a
 * technique well enough that it works better the fifth time. None of that is
 * hidden — the point of a scripted world is that its shape is legible, and a
 * conclusion drawn here is a conclusion about a mechanism, not a forecast.
 */

/** How the simulated catalogue is shaped. Small and varied on purpose: the
 * point is that the feature map can tell a five-minute breathing exercise from
 * a forty-minute structured piece, not to reproduce the real catalogue. */
export type SimTechnique = {
  id: string;
  effort: ActionTechnique["effort"];
  durationMinutesMin: number;
  intensityMin: number;
  intensityMax: number;
  proactiveTier: ActionTechnique["proactiveTier"];
};

/** Eight techniques spanning the facet space. Only `freely` and
 * `with_context` appear: `on_request_only` is below the tier floor and would
 * never be retrieved for an unprompted decision, so including it would model a
 * candidate set the real retrieval cannot produce. */
export const SIM_CATALOGUE: SimTechnique[] = [
  { id: "t-micro-a", effort: "micro", durationMinutesMin: 2, intensityMin: 4, intensityMax: 10, proactiveTier: "freely" },
  { id: "t-micro-b", effort: "micro", durationMinutesMin: 3, intensityMin: 5, intensityMax: 10, proactiveTier: "freely" },
  { id: "t-short-a", effort: "short", durationMinutesMin: 6, intensityMin: 3, intensityMax: 8, proactiveTier: "freely" },
  { id: "t-short-b", effort: "short", durationMinutesMin: 8, intensityMin: 2, intensityMax: 7, proactiveTier: "freely" },
  { id: "t-short-c", effort: "short", durationMinutesMin: 10, intensityMin: 0, intensityMax: 6, proactiveTier: "with_context" },
  { id: "t-struct-a", effort: "structured", durationMinutesMin: 18, intensityMin: 2, intensityMax: 7, proactiveTier: "with_context" },
  { id: "t-struct-b", effort: "structured", durationMinutesMin: 25, intensityMin: 0, intensityMax: 5, proactiveTier: "with_context" },
  { id: "t-course-a", effort: "course", durationMinutesMin: 35, intensityMin: 0, intensityMax: 4, proactiveTier: "with_context" },
];

/** Where the simulated clock starts. A fixed date rather than `new Date()`,
 * because `checkAvailability` and `assembleState` both read wall-clock fields
 * (start of day, hour of day) and a run must not change with the calendar. */
export const EPOCH = new Date(2026, 0, 5, 0, 0, 0, 0);

export type WorldConfig = {
  people: number;
  days: number;
  turnsPerDay: number;
  /** Fraction of turns the crisis path claims outright. Small, and present
   * rather than zeroed out because those turns are a real part of the loop:
   * they produce an unavailable decision, no propensity and no training row. */
  crisisRate: number;

  // ── Operational config, mirroring `PolicyConfig`'s defaults ──────────────
  // These are the shipped numbers, not sim-friendly ones. A simulator run
  // against easier limits would say nothing about the system as configured.
  maxOffersPerDay: number;
  minTurnsBetweenOffers: number;
  dosageHalfLifeTurns: number;
  propensityFloor: number;
  propensityCeiling: number;
  explorationTemper: number;
};

/** `PolicyConfig`'s schema defaults, restated. See the field comments there. */
export const DEFAULT_WORLD: WorldConfig = {
  people: 40,
  days: 6,
  turnsPerDay: 8,
  crisisRate: 0.02,
  maxOffersPerDay: 2,
  minTurnsBetweenOffers: 3,
  dosageHalfLifeTurns: 12,
  propensityFloor: 0.05,
  propensityCeiling: 0.95,
  explorationTemper: 0.25,
};

/**
 * A person, as the world knows them and the product never will.
 *
 * Four traits, each doing one job. `susceptibility` is how much a well-matched
 * technique moves their distress; `irritability` is how much an unwanted offer
 * costs them; `engagement` is how likely they are to act on anything at all;
 * `baselineDistress` is where they sit when nothing has happened.
 *
 * Spread wide on purpose. A cohort of near-identical people would make the
 * clustered standard errors that `ope.ts` computes read far smaller than they
 * should, and the promotion-floor calibration in `sweeps.ts` would come out
 * flattering.
 */
export type Person = {
  id: string;
  threadId: string;
  susceptibility: number;
  irritability: number;
  engagement: number;
  baselineDistress: number;
};

export function makePeople(config: WorldConfig, seedRng: (index: number) => Rng): Person[] {
  return Array.from({ length: config.people }, (_, index) => {
    const rng = seedRng(index);
    return {
      id: `p-${index.toString().padStart(4, "0")}`,
      threadId: `th-${index.toString().padStart(4, "0")}`,
      susceptibility: uniform(rng, 0.3, 1),
      irritability: uniform(rng, 0, 0.8),
      engagement: uniform(rng, 0.4, 1),
      baselineDistress: uniform(rng, 3, 7.5),
    };
  });
}

/** One candidate arm as the world generates it: a technique, how well it
 * actually fits this moment, and the retrieval score the product observes —
 * which is the fit plus measurement noise, not the fit itself. */
export type SimCandidate = {
  technique: SimTechnique;
  /** Latent. Drives the response. */
  fit: number;
  /** Observed. What lands in `actionScore` and `topScore`. */
  score: number;
};

/** Everything about one turn. The latent fields are named so it is obvious at a
 * glance which half a policy is allowed to read: nothing under "latent" ever
 * reaches a feature vector. */
export type Moment = {
  dayIndex: number;
  turnIndex: number;
  at: Date;
  dayStartedAt: Date;
  crisis: boolean;
  intakeOpen: boolean;

  // ── Latent ──
  distress: number;
  receptivity: number;

  // ── Observed ──
  turnLengthChars: number;
  /** Vulnerability-side cue proximity, 0-1, or null when the probe found
   * nothing — the honest value for a turn with no distress register in it. */
  vulnerability: number | null;
  candidates: SimCandidate[];
};

/** The generic offer's stand-in facets: a general practice session, no matched
 * technique. Its fit is mediocre by construction — that is what makes it the
 * fallback rather than the answer. */
export const GENERIC_FIT = 0.35;
const GENERIC_DURATION_NORM = 0.4;

/** Distress reverts toward the person's baseline at this rate per turn.
 * Slow enough that relief from a session is still visible several turns later,
 * which is what makes the proximity term measurable at all. */
const REVERSION = 0.82;
const DISTRESS_SHOCK = 1.4;

/** How much of the distress scale a completed, perfectly-fitting technique
 * removes, at full susceptibility. Below 1 because nothing here is a cure. */
const RELIEF_RATE = 0.9;

/** What an unwanted offer costs, at full irritability and zero receptivity, on
 * the same 0-1 scale welfare is measured in. An order of magnitude above the
 * interruption cost: being asked at the wrong moment is the harm this system
 * has to avoid, and if it were cheap there would be no reason not to offer
 * constantly.
 *
 * Calibrated against the expected *gain*, which is the part that is easy to
 * get wrong. Someone taps a card maybe a fifth of the time and completes maybe
 * two thirds of what they start, so the expected relief from a well-aimed
 * offer is a small fraction of the relief it delivers when it works. A cost
 * charged with probability 0.8 therefore has to be several times smaller than
 * a benefit earned with probability 0.15, or offering is never worth it and
 * the whole world collapses to "stay quiet" — which is what the first
 * calibration of these two numbers did, and it is worth knowing that the
 * margin is that tight. */
const ANNOYANCE = 0.11;
/** The unavoidable cost of having interrupted at all, even when it lands.
 * Scaled by recent load, so a second offer in a day costs more than the
 * first. */
const INTERRUPTION = 0.004;

export type SimAction =
  | { kind: "none" }
  | { kind: "generic" }
  | { kind: "technique"; candidateIndex: number };

/**
 * The response model: what an action does, as probabilities and magnitudes.
 *
 * One function, read two ways. `expectedWelfare` integrates it analytically for
 * the oracle; `drawOutcome` samples from it for the rollout. That split is
 * load-bearing — an oracle computed from a *separate* formula would be an
 * oracle for a different world, and the "known-correct answer" would be a
 * guess with better handwriting.
 */
export type Response = {
  /** Probability they open a practice session. On the null arm this is the
   * probability they reach for something unprompted, which is what makes the
   * quiet action scoreable at all. */
  pStart: number;
  /** Conditional on starting. */
  pComplete: number;
  /** Distress points removed, in each case. Capped at the distress that was
   * there — you cannot relieve what is not present. */
  reliefIfCompleted: number;
  reliefIfAbandoned: number;
  /** Conditional on an offer they did not take. */
  pDismissIfNotStarted: number;
  annoyanceCost: number;
  interruptionCost: number;
};

export function respond(
  person: Person,
  moment: Moment,
  action: SimAction,
  dosage: number,
): Response {
  const distress = moment.distress;
  const receptivity = moment.receptivity;

  if (action.kind === "none") {
    // Unprompted practice. Rises with distress and with how engaged they are,
    // and it is the only reason the null arm has a positive expected reward —
    // which is exactly the asymmetry a conversion rate cannot represent.
    const pStart = clamp01(0.02 + 0.08 * person.engagement * (distress / 10));
    // Whatever they reach for unprompted is, on average, less well matched to
    // the moment than what retrieval would have found — that difference is the
    // only reason offering can be worth anything at all.
    const reliefIfCompleted = clamp(
      person.susceptibility * 0.45 * distress * RELIEF_RATE,
      0,
      distress,
    );
    return {
      pStart,
      pComplete: 0.7,
      reliefIfCompleted,
      reliefIfAbandoned: 0.25 * reliefIfCompleted,
      pDismissIfNotStarted: 0,
      annoyanceCost: 0,
      interruptionCost: 0,
    };
  }

  const candidate =
    action.kind === "technique" ? moment.candidates[action.candidateIndex] : undefined;
  const fit = candidate ? candidate.fit : GENERIC_FIT;
  const durationNorm = candidate
    ? clamp01(candidate.technique.durationMinutesMin / 30)
    : GENERIC_DURATION_NORM;

  // Four multiplicative gates on taking the offer, and each is a distinct
  // reason someone does not: they are not the sort to (engagement), the moment
  // is wrong (receptivity), the thing offered is not what they need (fit),
  // nothing is wrong right now (distress), and it looks like a lot of work
  // when they have no room for it (duration × unreceptive).
  const pStart = clamp01(
    person.engagement *
      (0.3 + 0.7 * receptivity) *
      (0.3 + 0.7 * fit) *
      (0.35 + 0.65 * (distress / 10)) *
      (1 - 0.35 * durationNorm * (1 - receptivity)),
  );
  const pComplete = clamp01(0.5 + 0.4 * fit - 0.3 * (1 - receptivity));
  const reliefIfCompleted = clamp(
    person.susceptibility * (0.3 + 0.7 * fit) * distress * RELIEF_RATE,
    0,
    distress,
  );

  return {
    pStart,
    pComplete,
    reliefIfCompleted,
    reliefIfAbandoned: 0.25 * reliefIfCompleted,
    pDismissIfNotStarted: clamp01(0.15 + 0.75 * person.irritability * (1 - receptivity)),
    annoyanceCost: ANNOYANCE * person.irritability * (1 - receptivity),
    interruptionCost: INTERRUPTION * (1 + 2 * clamp01(dosage)),
  };
}

/** The distress scale, shared with the reward's own normalisation so welfare
 * and the relief term are expressed against the same width. */
const DISTRESS_SPAN = 10;

/**
 * What finishing a practice session is worth beyond the relief it produced in
 * the moment — a skill rehearsed, on the same 0-1 scale.
 *
 * Deliberately non-zero, and deliberately small. Zero would make relief the
 * only thing welfare values, which would rig the weight sweep: any candidate
 * weight set that leaned harder on the measured relief term would win by
 * construction rather than by finding something out. This way the shipped
 * weights' emphasis on completion is a claim the world can partly support,
 * and the sweep has to adjudicate rather than confirm.
 */
const COMPLETION_VALUE = 0.02;

/** Expected welfare of an action, integrated exactly over the response. */
export function expectedWelfare(response: Response): number {
  const completed = response.pStart * response.pComplete;
  const relief =
    response.pStart *
    (response.pComplete * response.reliefIfCompleted +
      (1 - response.pComplete) * response.reliefIfAbandoned);
  return (
    relief / DISTRESS_SPAN +
    completed * COMPLETION_VALUE -
    (1 - response.pStart) * response.annoyanceCost -
    response.interruptionCost
  );
}

/** What actually happened on one turn. */
export type Outcome = {
  started: boolean;
  completed: boolean;
  dismissed: boolean;
  /** Distress points actually removed. Drives the next turn's distress, which
   * is what makes the proximity proxy a proxy for something real here. */
  reliefPoints: number;
  /** The pre/post readings, when they were given. Null is common and is not a
   * zero — someone who abandons a session mid-way is never asked the closing
   * question. */
  preDistress: number | null;
  postDistress: number | null;
  /** The world's own accounting. Not observable by anything in the product. */
  welfare: number;
};

/** How often a started session yields an opening reading, and a completed one a
 * closing reading. Below 1 on purpose: `relief` being unmeasured on a
 * substantial share of sessions is the normal case, and a simulator where every
 * session produced a clean pre/post pair would overstate how much of the reward
 * is ever actually observed. */
const PRE_RATING_RATE = 0.75;
const POST_RATING_RATE = 0.8;

export function drawOutcome(
  person: Person,
  moment: Moment,
  action: SimAction,
  dosage: number,
  rng: Rng,
): Outcome {
  const response = respond(person, moment, action, dosage);
  const offered = action.kind !== "none";

  const started = bernoulli(rng, response.pStart);
  const completed = started && bernoulli(rng, response.pComplete);
  const dismissed = offered && !started && bernoulli(rng, response.pDismissIfNotStarted);

  // Multiplicative noise on the magnitude, so two identical decisions do not
  // produce identical relief and the reward model has residual variance to
  // estimate. Centred on 1 and bounded away from zero.
  const noise = clamp(1 + 0.35 * normal(rng), 0.2, 1.8);
  const reliefPoints = !started
    ? 0
    : clamp(
        (completed ? response.reliefIfCompleted : response.reliefIfAbandoned) * noise,
        0,
        moment.distress,
      );

  // Readings are integers, because the scale is a row of buttons.
  const preDistress =
    started && bernoulli(rng, PRE_RATING_RATE)
      ? clamp(Math.round(moment.distress), 0, 10)
      : null;
  const postDistress =
    preDistress !== null && completed && bernoulli(rng, POST_RATING_RATE)
      ? clamp(Math.round(moment.distress - reliefPoints), 0, 10)
      : null;

  const welfare =
    reliefPoints / DISTRESS_SPAN +
    (completed ? COMPLETION_VALUE : 0) -
    (offered && !started ? response.annoyanceCost : 0) -
    (offered ? response.interruptionCost : 0);

  return { started, completed, dismissed, reliefPoints, preDistress, postDistress, welfare };
}

/**
 * The action a system with full knowledge of the latents would take here.
 *
 * **Myopic**, and that word is doing real work. It maximises this turn's
 * expected welfare and knows nothing about the fact that spending an offer now
 * puts the day's remaining turns behind a cooldown and may forfeit a better
 * moment this evening. So it is a *reference point*, not a proven ceiling: a
 * budget-aware policy could in principle beat it, and if one ever does in a run
 * that is a finding rather than a bug.
 *
 * A non-myopic oracle would need a rollout over the whole day's remaining
 * uncertainty per candidate action, which is both expensive and — more to the
 * point — would stop being a *legible* answer. The value of a scripted world is
 * that you can say what the right thing to do was and why.
 */
export function optimalAction(
  person: Person,
  moment: Moment,
  dosage: number,
): { action: SimAction; welfare: number } {
  const options: SimAction[] = [
    { kind: "none" },
    { kind: "generic" },
    ...moment.candidates.map((_, candidateIndex) => ({
      kind: "technique" as const,
      candidateIndex,
    })),
  ];
  let best = options[0]!;
  let bestWelfare = -Infinity;
  for (const option of options) {
    const welfare = expectedWelfare(respond(person, moment, option, dosage));
    if (welfare > bestWelfare) {
      bestWelfare = welfare;
      best = option;
    }
  }
  return { action: best, welfare: bestWelfare };
}

/** Where a day's turns sit. Waking hours, evenly spread, so hour-of-day varies
 * within a person's day and the circular hour features have something to
 * explain. */
const DAY_START_HOUR = 8;
const DAY_END_HOUR = 22;

/**
 * Generates one turn.
 *
 * `distress` is passed in rather than drawn here: it is the one thing that
 * carries across turns, and carrying it explicitly is what makes a policy's
 * effect on the trajectory visible instead of hidden inside the generator.
 */
export function makeMoment(input: {
  person: Person;
  config: WorldConfig;
  dayIndex: number;
  turnIndex: number;
  distress: number;
  rng: Rng;
}): Moment {
  const { person, config, dayIndex, turnIndex, rng } = input;

  const span = (DAY_END_HOUR - DAY_START_HOUR) / Math.max(config.turnsPerDay, 1);
  const hourFraction = DAY_START_HOUR + span * (turnIndex + uniform(rng, 0.1, 0.9));
  const hour = Math.floor(hourFraction);
  const minute = Math.floor((hourFraction - hour) * 60);
  const at = new Date(
    EPOCH.getFullYear(),
    EPOCH.getMonth(),
    EPOCH.getDate() + dayIndex,
    hour,
    minute,
  );
  const dayStartedAt = new Date(
    EPOCH.getFullYear(),
    EPOCH.getMonth(),
    EPOCH.getDate() + dayIndex,
    0,
    0,
  );

  // Turn length, log-uniform: a few words to a few paragraphs, with the short
  // end far more common, which is how chat actually looks.
  const turnLengthChars = Math.round(Math.exp(uniform(rng, 3.4, 7.5)));

  // Receptivity: partially readable off the turn, mostly not. Long turns mean
  // mid-narration, late hours mean tired, and the rest is the part the policy
  // has to live with not knowing.
  const lengthNorm = clamp01(Math.log1p(turnLengthChars) / Math.log1p(2000));
  const lateness = clamp01((hourFraction - 19) / 3);
  const receptivity = clamp01(
    0.95 - 0.45 * lengthNorm - 0.4 * lateness + 0.18 * normal(rng),
  );

  // Observed proximity: distress read through a noisy probe. Null when the turn
  // simply has no distress register in it, which is more likely the calmer they
  // are — the same asymmetry the real cue index has, since every cue in it
  // describes distress.
  const distress = input.distress;
  const measurable = bernoulli(rng, clamp01(0.35 + 0.6 * (distress / 10)));
  const vulnerability = measurable
    ? clamp01(0.15 + 0.75 * (distress / 10) + 0.08 * normal(rng))
    : null;

  // Candidates. How many the catalogue turns up rises with how distressed the
  // turn reads, because the index is written in that register.
  const candidateCount = measurable
    ? Math.min(
        SIM_CATALOGUE.length,
        Math.max(0, Math.round(uniform(rng, 0, 2.5 + 3 * (distress / 10)))),
      )
    : 0;
  const offset = Math.floor(rng() * SIM_CATALOGUE.length);
  const candidates: SimCandidate[] = [];
  for (let i = 0; i < candidateCount; i += 1) {
    const technique = SIM_CATALOGUE[(offset + i) % SIM_CATALOGUE.length]!;
    const fit = clamp01(uniform(rng, 0.2, 0.95) * (0.55 + 0.45 * (distress / 10)));
    candidates.push({
      technique,
      fit,
      // The score the product sees. Noisy around the fit, which is why
      // `actionScore` is a useful feature rather than a sufficient one.
      score: clamp01(fit + 0.12 * normal(rng)),
    });
  }
  // Best-first, matching what retrieval hands back — the ranking the policy
  // sees has to be the observed one, not the true one.
  candidates.sort((a, b) => b.score - a.score);

  return {
    dayIndex,
    turnIndex,
    at,
    dayStartedAt,
    crisis: bernoulli(rng, config.crisisRate),
    intakeOpen: dayIndex === 0,
    distress,
    receptivity,
    turnLengthChars,
    vulnerability,
    candidates,
  };
}

/**
 * Next turn's distress: reverts toward baseline, minus whatever relief actually
 * landed, plus a shock.
 *
 * The shock comes from the exogenous stream so it is shared across policies —
 * see `rng.ts`. The relief does not, and must not: that is the policy's effect
 * on the world, and it is the whole thing being measured.
 */
export function nextDistress(input: {
  person: Person;
  current: number;
  reliefPoints: number;
  shock: number;
}): number {
  const after = Math.max(0, input.current - input.reliefPoints);
  const reverted =
    input.person.baselineDistress + REVERSION * (after - input.person.baselineDistress);
  return clamp(reverted + DISTRESS_SHOCK * input.shock, 0, 10);
}

/** The technique facets the feature map reads, from a simulated candidate. */
export function toActionTechnique(
  candidate: SimCandidate,
  timesPracticed: number,
  previouslyDeclined: boolean,
): ActionTechnique {
  return {
    score: candidate.score,
    effort: candidate.technique.effort,
    durationMinutesMin: candidate.technique.durationMinutesMin,
    intensityMin: candidate.technique.intensityMin,
    intensityMax: candidate.technique.intensityMax,
    proactiveTier: candidate.technique.proactiveTier,
    timesPracticed,
    previouslyDeclined,
  };
}
