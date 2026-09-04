import {
  GENERIC_ARM,
  NONE_ARM,
  sampleAction,
  type PolicyParams,
} from "@repo/ai/jitai/policy";
import type { Rng } from "./rng";
import type { WorldConfig } from "./world";

/**
 * The policies being compared, and the three baselines the learned one has to
 * beat.
 *
 * ## Which baselines, and one that is deliberately absent
 *
 * **always-offer**, **never-offer** and **uniform-random**. Between them they
 * bracket the decision: one ignores the moment and acts, one ignores the moment
 * and abstains, one ignores the moment and flips a coin over the whole action
 * set. A learned policy that cannot beat all three has not learned that *when*
 * matters, which is the only claim this subsystem makes.
 *
 * **The threshold gate this replaced is not a baseline, on purpose.** Beating
 * it would prove nothing about whether the reward is right — it would prove the
 * gate was badly tuned, which nobody doubts — and treating today's behaviour as
 * a bar to clear is how the old behaviour creeps back in as a target. The
 * standing principle is no backwards optimisation, and a baseline is a
 * measurement of what you consider success.
 *
 * ## Why the baselines are deterministic and the learned policy is not
 *
 * always-offer and never-offer are evaluated exactly as described: no clipping,
 * no exploration floor. The learned policy is evaluated *as it would be
 * served* — through `sampleAction`, with propensities clipped into
 * `[propensityFloor, propensityCeiling]`, which means it spends a real share of
 * its turns on arms it does not prefer. That asymmetry is not a handicap
 * introduced for fairness; it is the comparison that matters. The question is
 * whether the thing we would actually ship beats the alternatives, exploration
 * cost included. `compare.ts` also reports the same parameters run greedily, so
 * the cost of the floor is visible as a number rather than argued about.
 *
 * ## Why only one of these ever produces training data
 *
 * A deterministic policy logs propensities of 1 and 0, and no estimator can
 * recover anything from that — it is precisely the fault that made the
 * predecessor's data unusable. So the baselines are evaluated and never
 * logged; every training row in `learn.ts` comes from the randomized policy.
 */

/** An arm as the simulator assembles it: the feature vector the model scores,
 * plus the two facts a baseline needs to make its choice without reading
 * features back out of the vector by index. */
export type SimArm = {
  id: string;
  features: number[];
  kind: "none" | "generic" | "technique";
  /** The observed retrieval score. Zero for the two non-technique arms. */
  score: number;
};

export type Choice = {
  index: number;
  /** The probability the acting policy assigned to this arm. `1` for a
   * deterministic policy, which is exactly why such a policy cannot be
   * learned from. */
  propensity: number;
};

export type SimPolicy = {
  id: string;
  label: string;
  /** Whether decisions taken under this policy are usable as training data.
   * False for everything deterministic. */
  loggable: boolean;
  /**
   * Picks an arm.
   *
   * `optimalIndex` is the arm a system with full knowledge of the world's
   * latent variables would take. Only the oracle reads it; it is passed to
   * every policy so that the latents never have to be handed to a policy at
   * all, which keeps "what a policy may know" enforced by the signature rather
   * than by a comment.
   */
  choose(arms: SimArm[], rng: Rng, optimalIndex: number): Choice;
};

export const NEVER_OFFER: SimPolicy = {
  id: "never-offer",
  label: "never offer",
  loggable: false,
  choose: (arms) => ({
    index: arms.findIndex((arm) => arm.id === NONE_ARM),
    propensity: 1,
  }),
};

/**
 * Offers on every available turn, taking the best-scoring technique when
 * retrieval found one and the generic session otherwise.
 *
 * The *strongest* always-offer rather than a naive one — picking at random
 * among the offer arms would be a weaker baseline, and a weaker baseline is a
 * lower bar. Note that the daily budget and the turn spacing still apply, so
 * this does not offer on every turn; it offers on the first eligible turns of
 * each day, whatever those turns happen to look like. That is the interesting
 * failure mode, and it is why this baseline is not simply catastrophic: the
 * question becomes *which* two moments a day get the offers, which is exactly
 * the question the policy exists to answer.
 */
export const ALWAYS_OFFER: SimPolicy = {
  id: "always-offer",
  label: "always offer",
  loggable: false,
  choose: (arms) => {
    let bestIndex = -1;
    let bestScore = -Infinity;
    arms.forEach((arm, index) => {
      if (arm.kind === "technique" && arm.score > bestScore) {
        bestScore = arm.score;
        bestIndex = index;
      }
    });
    if (bestIndex === -1) bestIndex = arms.findIndex((arm) => arm.id === GENERIC_ARM);
    return { index: bestIndex, propensity: 1 };
  },
};

/** Uniform over the whole action set, the null arm included. The only baseline
 * that is loggable, and it is the honest description of what the shipped
 * uninformative prior nearly is on turn one. */
export const UNIFORM_RANDOM: SimPolicy = {
  id: "uniform-random",
  label: "uniform random",
  loggable: true,
  choose: (arms, rng) => {
    const index = Math.min(arms.length - 1, Math.floor(rng() * arms.length));
    return { index, propensity: 1 / arms.length };
  },
};

/** The reference point. Not a baseline — nothing could ship it, since it reads
 * variables that do not exist outside the simulator. */
export const ORACLE: SimPolicy = {
  id: "myopic-optimal",
  label: "myopic optimal (reference)",
  loggable: false,
  choose: (_arms, _rng, optimalIndex) => ({ index: optimalIndex, propensity: 1 }),
};

/**
 * The policy that ships: Thompson sampling over the fitted posterior, with the
 * propensity clip that makes every arm stay observable.
 *
 * Calls the real `sampleAction`, deliberately. A simulator that reimplemented
 * the draw would be calibrating something nobody serves — the same reason the
 * promotion rule moved into `@repo/ai/jitai` rather than being copied here.
 */
export function thompsonPolicy(
  params: PolicyParams,
  config: Pick<
    WorldConfig,
    "propensityFloor" | "propensityCeiling" | "explorationTemper"
  >,
  options: { id?: string; label?: string; draws?: number } = {},
): SimPolicy {
  return {
    id: options.id ?? "learned",
    label: options.label ?? "learned (as served)",
    loggable: true,
    choose: (arms, rng) => {
      const result = sampleAction(
        arms,
        {
          mean: params.mean,
          stddev: params.stddev,
          propensityFloor: config.propensityFloor,
          propensityCeiling: config.propensityCeiling,
          explorationTemper: config.explorationTemper,
          draws: options.draws,
        },
        rng,
      );
      const index = arms.findIndex((arm) => arm.id === result.chosenId);
      return { index, propensity: result.propensity };
    },
  };
}

/**
 * The same parameters, taken greedily.
 *
 * A diagnostic rather than a candidate: it has no propensities worth logging
 * and it would stop observing the arms it is confident about, which is the
 * failure the clip exists to prevent. What it is good for is pricing the
 * exploration floor — the gap between this and `thompsonPolicy` on the same
 * parameters is what the floor costs in welfare, which is the number to look at
 * before anyone argues about changing it.
 */
export function greedyPolicy(
  params: PolicyParams,
  options: { id?: string; label?: string } = {},
): SimPolicy {
  return {
    id: options.id ?? "learned-greedy",
    label: options.label ?? "learned (greedy, diagnostic)",
    loggable: false,
    choose: (arms) => {
      let bestIndex = 0;
      let bestScore = -Infinity;
      arms.forEach((arm, index) => {
        let score = 0;
        for (let i = 0; i < params.mean.length; i += 1) {
          score += (params.mean[i] ?? 0) * (arm.features[i] ?? 0);
        }
        if (score > bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      });
      return { index: bestIndex, propensity: 1 };
    },
  };
}
