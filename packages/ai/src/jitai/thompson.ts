/**
 * Action selection: Thompson sampling with clipped, logged propensities.
 *
 * ## Why sampling and not argmax
 *
 * An argmax policy stops observing the arms it is confident about, and an
 * estimate it can no longer correct is an estimate that stays wrong — a system
 * becoming certain of something because it stopped looking. Sampling from the
 * posterior explores in proportion to how uncertain the model actually is,
 * which is both the standard answer and the frugal one: it spends exploration
 * where the ignorance is.
 *
 * ## Why the propensity is computed rather than assumed
 *
 * A single posterior draw picks an arm but does not tell you the probability of
 * having picked it, and that probability is the one number every estimator
 * downstream divides by. So the distribution is estimated by drawing the
 * posterior many times and counting how often each arm wins. It costs a few
 * hundred multiply-adds — nothing next to the database read that precedes it —
 * and it turns "we sampled" into "we sampled with a known probability", which
 * is the difference between telemetry and evidence.
 *
 * ## Why the probabilities are clipped
 *
 * Every arm keeps a floor of probability and none exceeds a ceiling. Without a
 * floor, an arm the policy dislikes disappears from the data entirely and can
 * never be re-evaluated; without a ceiling, the confident arm crowds the others
 * out. Clipping is also what makes the inverse-propensity weights bounded — an
 * arm with probability 0.001 contributes a weight of 1,000 and one row then
 * dominates the whole estimate.
 *
 * The clip is deliberately part of the *policy*, not a post-hoc adjustment: the
 * distribution the draw is taken from is the distribution that gets logged.
 *
 * It is applied in **two stages** — offer-versus-quiet, then which offer — and
 * that is load-bearing rather than tidy. See `clipDecisionThenChoice`.
 */

import { NONE_ARM } from "./features";

/** A deterministic source of randomness, injected so tests are reproducible
 * and so nothing here reaches for a global. */
export type Rng = () => number;

export type ArmInput = {
  /** Stable identifier for this arm — an action kind, or a technique id. */
  id: string;
  features: number[];
};

export type SamplingConfig = {
  /** Posterior mean, one weight per feature. */
  mean: number[];
  /** Per-feature posterior standard deviation.
   *
   * A diagonal approximation rather than a full covariance matrix, and that is
   * a deliberate simplification with a cost: correlated features get explored
   * as if independent, so the exploration is a little less efficient than it
   * could be. What it buys is that a policy is a pair of flat arrays — readable,
   * diffable, and storable as JSON that a person can inspect. Worth revisiting
   * only if exploration efficiency ever becomes the binding constraint, which
   * at this scale it will not be. */
  stddev: number[];
  propensityFloor: number;
  propensityCeiling: number;
  /**
   * Scales the posterior spread the draw is taken from, 0 to 1.
   *
   * ## Why exploration needs a scale at all
   *
   * Textbook Thompson sampling explores exactly as much as the posterior is
   * wide, and that is the right amount when an action is free. Here it is not:
   * `maxOffersPerDay` ships at 2, so a slot spent on an arm the policy did not
   * prefer is not merely a worse action — it is a slot the best moment later
   * that day cannot use. The cost of exploring is the value of the *forgone*
   * offer, which is far larger than the cost of one mediocre one.
   *
   * The simulator measured this. On a scripted world the fitted parameters
   * were worth about three standard errors of welfare over staying quiet, and
   * serving them through an untempered draw gave back all of it — the served
   * policy was indistinguishable from offering on every eligible turn, while
   * the same parameters taken greedily beat every baseline comfortably. The
   * posterior stays wide for a long time, too: mean spread fell from 0.08 to
   * 0.047 over four thousand decisions and shrinks with the square root of
   * that, so this is months of the cold start rather than a first week.
   *
   * ## Why tempering is safe, and what it is not
   *
   * It is **not** a step toward argmax. The propensity clip is what guarantees
   * every arm stays observable, and the clip is downstream of this: at a
   * temper of zero the distribution collapses onto the preferred arm and is
   * then projected back into `[floor, ceiling]`, so the null arm still gets its
   * floor and every offer arm still gets a strictly positive share. What
   * tempering removes is the *unbudgeted* exploration on top of that. The
   * effect is to make the exploration rate something specified — by the floor —
   * rather than a side effect of how wide a fit happened to come out.
   *
   * Defaults to 1 when absent, so a caller that does not know about this gets
   * ordinary Thompson sampling.
   */
  explorationTemper?: number;
  /** Posterior draws used to estimate the distribution. A hundred is enough for
   * probabilities we then clip to two decimal places anyway. */
  draws?: number;
};

export type SamplingResult = {
  /** The arm to act on. */
  chosenId: string;
  /** Its probability under the clipped distribution — the number that gets
   * logged and that every estimator divides by. */
  propensity: number;
  /** The full distribution, so a different policy can be evaluated against the
   * same action set later. A single scalar cannot support that. */
  distribution: { id: string; p: number }[];
  /** Whether the chosen arm was not the highest-scoring one. Recorded rather
   * than re-derived later, because the parameters that made it so will have
   * moved on. */
  explored: boolean;
};

const DEFAULT_DRAWS = 100;

/** Box–Muller. Two uniforms in, one standard normal out — the tail is
 * unbounded, which matters: a truncated normal would quietly stop exploring
 * the arms furthest from the mean, which are exactly the ones exploration is
 * for. */
function standardNormal(rng: Rng): number {
  let u = rng();
  // `Math.log(0)` is -Infinity; nudge a zero draw off the boundary rather than
  // letting a one-in-a-billion uniform produce a NaN weight.
  if (u <= 0) u = Number.EPSILON;
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function dot(a: number[], b: number[]): number {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) sum += a[i]! * b[i]!;
  return sum;
}

/**
 * Projects a distribution into `[floor, ceiling]` while keeping it a
 * distribution.
 *
 * Not clip-then-renormalise, which does not work: renormalising pushes the
 * clipped values back out, so a single pass leaves probabilities violating the
 * very bound the clip exists to guarantee — and the database rejects those
 * outright. An earlier version iterated clip-and-renormalise hoping to
 * converge; on `[1, 0, 0]` with a ceiling of 0.8 it oscillates and never does.
 *
 * Instead this finds the single additive shift λ for which clamping every
 * value to `[floor, ceiling]` sums to exactly 1. The clamped sum is monotone
 * in λ, so bisection converges, and the result preserves the ordering the
 * posterior produced: relative preference survives, the bounds hold exactly.
 *
 * Exported because it carries the guarantee the whole design rests on — every
 * arm stays observable — and that is worth testing on its own.
 */
export function clipDistribution(
  probabilities: number[],
  floor: number,
  ceiling: number,
): number[] {
  const n = probabilities.length;
  if (n === 0) return [];

  const uniform = () => probabilities.map(() => 1 / n);
  // With enough arms the floor alone exceeds 1, and with too low a ceiling the
  // bounds cannot reach 1 at all. Both are misconfigurations rather than
  // states to handle gracefully, and in both the uniform distribution is the
  // most exploratory answer available — the right direction to fail in.
  if (floor * n >= 1) return uniform();
  if (ceiling * n <= 1) return uniform();

  const clampAll = (shift: number) =>
    probabilities.map((p) => Math.min(Math.max(p + shift, floor), ceiling));
  const total = (shift: number) => clampAll(shift).reduce((sum, p) => sum + p, 0);

  // Bounds on λ. Probabilities and limits both live in [0, 1], so a shift
  // outside [-1, 1] cannot change a clamped sum that these bounds do not
  // already pin.
  let lo = -1;
  let hi = 1;
  for (let iteration = 0; iteration < 60; iteration += 1) {
    const mid = (lo + hi) / 2;
    if (total(mid) < 1) lo = mid;
    else hi = mid;
  }
  return clampAll((lo + hi) / 2);
}

/**
 * Projects a distribution while keeping the offer-versus-quiet split inside the
 * bounds, rather than every arm's share of it.
 *
 * ## Why the clip is applied in two stages
 *
 * A flat clip across every arm biases the policy toward offering, and the bias
 * grows with how many candidates retrieval happened to return. With `n` arms
 * and a floor of `f`, the null arm gets one share of the floor and the offer
 * arms get `n - 1` between them, so the probability of offering *something* is
 * at least `(n - 1) · f` whatever the policy prefers. At the floor of 0.05 and
 * `RetrievalConfig.maxResults` of 10 that is 0.55: a turn with a full candidate
 * list would have to offer more than half the time, and a policy that had
 * learned to stay quiet could not act on it. The premise of the whole reward
 * design is that staying quiet is an action with a reward; a sampler that
 * cannot choose it is a sampler that makes the premise unreachable.
 *
 * So the decision is clipped where the decision is: **offer or not** gets the
 * floor and the ceiling, and the offer block's mass is then divided among the
 * offer arms under the same bounds *conditionally*. `P(quiet)` lands in
 * `[floor, ceiling]` exactly, independent of the candidate count, and every
 * offer arm still keeps a strictly positive share — `floor · P(offer)` at
 * worst — so nothing becomes unobservable. That lower bound is looser than the
 * flat clip's, which is a real cost: an arm at 0.0025 can produce an
 * importance weight of 400. `OpeConfig.maxWeight` bounds that and reports how
 * often it bit, which is a trade that can be inspected — whereas a structural
 * bias toward offering is one that would never have shown up in any diagnostic.
 *
 * The simulator is what found this. A learned policy taken greedily beat every
 * baseline on the world's own welfare; the same parameters served through a
 * flat clip did not, because the floor was spending the day's offer budget on
 * turns the policy had not chosen.
 */
function clipDecisionThenChoice(
  raw: number[],
  nullIndex: number,
  floor: number,
  ceiling: number,
): number[] {
  const n = raw.length;
  if (n === 1) return [1];

  const rawQuiet = raw[nullIndex] ?? 0;
  const rawOffer = 1 - rawQuiet;

  // Stage one: the decision. A two-element clip, so the bounds apply to the
  // quantity a person actually experiences — whether anything arrived.
  const [quiet, offer] = clipDistribution([rawQuiet, rawOffer], floor, ceiling) as [
    number,
    number,
  ];

  // Stage two: the choice among offers, conditional on offering. A uniform
  // conditional when the posterior gave the whole block no mass — there is
  // nothing to preserve the ordering of, and uniform is the most exploratory
  // answer available.
  const offerIndices: number[] = [];
  for (let i = 0; i < n; i += 1) if (i !== nullIndex) offerIndices.push(i);
  const conditionalRaw = offerIndices.map((index) =>
    rawOffer > 0 ? (raw[index] ?? 0) / rawOffer : 1 / offerIndices.length,
  );
  const conditional = clipDistribution(conditionalRaw, floor, ceiling);

  const result = new Array<number>(n).fill(0);
  result[nullIndex] = quiet;
  offerIndices.forEach((index, position) => {
    result[index] = offer * (conditional[position] ?? 0);
  });
  return result;
}

/**
 * The probability this policy assigns to each arm.
 *
 * Split out from `sampleAction` for one reason, and it is the reason
 * off-policy evaluation is trustworthy at all: an estimator has to score the
 * distribution the policy *would actually serve*, clip and all. Re-deriving it
 * from the same description would be a second implementation of the served
 * behaviour, and the day the two drifted the estimate would be of a policy
 * nobody ran.
 *
 * Throws on an empty arm list rather than returning a null action: the caller
 * always has at least the null arm and the generic offer, so an empty set means
 * the action space was assembled wrongly, and silently doing nothing would hide
 * that for as long as it took someone to notice offers had stopped.
 */
export function actionDistribution(
  arms: ArmInput[],
  config: SamplingConfig,
  rng: Rng,
): number[] {
  if (arms.length === 0) {
    throw new Error("actionDistribution called with no arms");
  }

  const draws = config.draws ?? DEFAULT_DRAWS;
  // Clamped rather than trusted: a temper above 1 would widen the posterior
  // beyond what the data supports, and a negative one is meaningless.
  const temper = Math.min(Math.max(config.explorationTemper ?? 1, 0), 1);
  const wins = new Array<number>(arms.length).fill(0);

  for (let draw = 0; draw < draws; draw += 1) {
    // One posterior sample of the weight vector, shared across arms within a
    // draw. Sampling per arm instead would compare each against a different
    // model, which is not what "which arm does this model prefer" means.
    const sampled = config.mean.map(
      (m, i) => m + (config.stddev[i] ?? 0) * temper * standardNormal(rng),
    );

    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < arms.length; i += 1) {
      const score = dot(sampled, arms[i]!.features);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    wins[bestIndex] = (wins[bestIndex] ?? 0) + 1;
  }

  const raw = wins.map((count) => count / draws);

  // The null arm, if it is in this set. A caller that assembled an action space
  // without it — no production path does, and the simulator's baselines that
  // do are not served — falls back to the flat clip, which is the right
  // behaviour for a set where there is no offer-versus-quiet split to protect.
  const nullIndex = arms.findIndex((arm) => arm.id === NONE_ARM);
  if (nullIndex < 0) {
    return clipDistribution(raw, config.propensityFloor, config.propensityCeiling);
  }
  return clipDecisionThenChoice(
    raw,
    nullIndex,
    config.propensityFloor,
    config.propensityCeiling,
  );
}

/**
 * Draws an arm, and reports the probability it was drawn with.
 */
export function sampleAction(
  arms: ArmInput[],
  config: SamplingConfig,
  rng: Rng,
): SamplingResult {
  const clipped = actionDistribution(arms, config, rng);

  // The arm the mean model prefers — what an argmax policy would have taken,
  // and therefore what "explored" is measured against.
  let greedyIndex = 0;
  let greedyScore = -Infinity;
  arms.forEach((arm, index) => {
    const score = dot(config.mean, arm.features);
    if (score > greedyScore) {
      greedyScore = score;
      greedyIndex = index;
    }
  });

  // Inverse-transform sampling from the clipped distribution, so the arm taken
  // is drawn from exactly the distribution that gets logged. Estimating the
  // distribution and then drawing from the raw posterior again would log a
  // probability the draw did not come from.
  const target = rng();
  let cumulative = 0;
  let chosenIndex = clipped.length - 1;
  for (let i = 0; i < clipped.length; i += 1) {
    cumulative += clipped[i]!;
    if (target <= cumulative) {
      chosenIndex = i;
      break;
    }
  }

  return {
    chosenId: arms[chosenIndex]!.id,
    propensity: clipped[chosenIndex]!,
    distribution: arms.map((arm, index) => ({ id: arm.id, p: clipped[index]! })),
    explored: chosenIndex !== greedyIndex,
  };
}

/**
 * Reads a policy's stored parameters, degrading to the prior rather than
 * throwing.
 *
 * A `PolicyVersion.params` row is JSON written by some build of this code, and
 * it is read on a hot path — a row written under a different feature
 * specification, or half-written by a bug, must not take a person's reply down
 * with it. Falling back to the prior means the turn still gets a decision, and
 * a near-uniform one, which is the safe direction: the daily budget and the
 * tier floor bound what a maximally uncertain policy can actually do.
 *
 * Shared with the training path, which reads the *active* policy's parameters
 * back for exactly the same reason and must interpret them identically — a
 * second reader that disagreed about what a stored policy means would evaluate
 * something nobody was serving.
 */
export function readPolicyParams(
  params: unknown,
  featureCount: number,
): { mean: number[]; stddev: number[] } {
  const prior = uninformativePrior(featureCount);
  if (typeof params !== "object" || params === null) return prior;
  const { mean, stddev } = params as { mean?: unknown; stddev?: unknown };
  if (!Array.isArray(mean) || !Array.isArray(stddev)) return prior;
  if (mean.length !== featureCount || stddev.length !== featureCount) return prior;
  if (
    !mean.every((v) => typeof v === "number" && Number.isFinite(v)) ||
    !stddev.every((v) => typeof v === "number" && Number.isFinite(v))
  ) {
    return prior;
  }
  return { mean: mean as number[], stddev: stddev as number[] };
}

/**
 * The uninformative starting policy: zero weights, unit spread.
 *
 * Zero mean makes every arm score identically, so the win counts come out near
 * uniform and the first weeks of data are informative about every arm rather
 * than about whichever one a hand-set prior happened to favour. Deliberately
 * *not* a reconstruction of the thresholds this replaces — reproducing them
 * would spend the cold start confirming the behaviour being replaced.
 *
 * What keeps a near-uniform policy safe is not the prior: it is the daily
 * budget, the turn spacing, and the tier floor, none of which the policy can
 * touch.
 */
export function uninformativePrior(featureCount: number): {
  mean: number[];
  stddev: number[];
} {
  return {
    mean: new Array<number>(featureCount).fill(0),
    stddev: new Array<number>(featureCount).fill(1),
  };
}
