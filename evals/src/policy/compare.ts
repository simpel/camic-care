import type { PolicyParams, RewardWeightTable } from "@repo/ai/jitai/policy";
import {
  ALWAYS_OFFER,
  NEVER_OFFER,
  ORACLE,
  UNIFORM_RANDOM,
  greedyPolicy,
  thompsonPolicy,
  type SimPolicy,
} from "./policies";
import { correlation } from "./rng";
import { rollout, welfareByPerson, type RolloutMetrics } from "./simulate";
import type { WorldConfig } from "./world";

/**
 * The comparison the simulator exists to produce.
 *
 * Every policy is run over the **same cohort with the same seed**, so the
 * exogenous half of the world — who these people are, what a turn looks like,
 * how someone responds to a given action — is identical across the table. Then
 * the difference between two rows is the difference between two policies and
 * not between two samples. Without that, at forty people and a few thousand
 * turns, the cohort-to-cohort spread is larger than every effect being
 * measured and the table means nothing.
 *
 * ## Why the difference is paired per person and not per turn
 *
 * A person's total welfare over the run is one observation. Turns cannot be
 * paired, because a policy that helps somebody genuinely leaves them somewhere
 * else on the next turn — the trajectory *is* the effect. Pairing at the person
 * level keeps the variance reduction that matters (people differ enormously in
 * susceptibility and irritability, and that spread cancels) while making no
 * claim the design cannot support.
 *
 * The standard error is across people for the same reason `ope.ts` clusters its
 * own: an unclustered error bar over turns would shrink with the turn count and
 * report precision about correlated turns rather than about people.
 */

export type ComparisonRow = RolloutMetrics & {
  /** Welfare per turn, minus the reference policy's, and the standard error of
   * that paired difference across people. Null on the reference row itself. */
  liftPerTurn: number | null;
  liftStdErr: number | null;
  /** The lift in standard errors. The number to read: anything inside about two
   * is a difference this cohort cannot resolve. */
  liftStdErrs: number | null;
};

export type ComparisonInput = {
  config: WorldConfig;
  /** One cohort, or several pooled.
   *
   * Several is the honest form for a claim about a policy rather than about a
   * cohort. Whether offering is worth anything at all varies noticeably between
   * cohorts — susceptibility and irritability are drawn per person, and forty
   * people is not many — so a single cohort can rank two policies the way that
   * cohort happens to fall. Pooling keeps the pairing (every policy still meets
   * every person) while putting the cohort draw inside the error bar instead of
   * underneath it. */
  seed: number | number[];
  policies: SimPolicy[];
  /** Which policy the lift column is measured against. Defaults to
   * `never-offer`: staying quiet is the honest status quo for a system whose
   * learner is switched off, and it is the baseline a bad policy loses to. */
  referenceId?: string;
  weightTable?: RewardWeightTable;
};

export type Comparison = {
  referenceId: string;
  rows: ComparisonRow[];
  /** Per-person welfare for each policy, keyed by policy id. Kept so a caller
   * can pair *any* two policies rather than only against the reference — the
   * claim this suite makes is against three baselines, and three lift columns
   * against one reference cannot express it. */
  byPerson: Map<string, Map<number, number>>;
};

/** Mean per-person welfare difference, and its standard error across people. */
export function pairedDifference(
  a: Map<number, number>,
  b: Map<number, number>,
): { mean: number; stdErr: number; n: number } {
  const differences: number[] = [];
  for (const [person, value] of a) {
    const other = b.get(person);
    if (other === undefined) continue;
    differences.push(value - other);
  }
  const n = differences.length;
  if (n === 0) return { mean: 0, stdErr: 0, n: 0 };
  const mean = differences.reduce((sum, d) => sum + d, 0) / n;
  if (n < 2) return { mean, stdErr: 0, n };
  const variance =
    differences.reduce((sum, d) => sum + (d - mean) * (d - mean), 0) / (n - 1);
  return { mean, stdErr: Math.sqrt(variance / n), n };
}

export function comparePolicies(input: ComparisonInput): Comparison {
  const referenceId = input.referenceId ?? NEVER_OFFER.id;
  const seeds = Array.isArray(input.seed) ? input.seed : [input.seed];

  const results = input.policies.map((policy) => {
    const byPerson = new Map<number, number>();
    let turns = 0;
    let availableTurns = 0;
    let offersDelivered = 0;
    let vetoes = 0;
    let welfare = 0;
    const rewards: number[] = [];
    const agreements: boolean[] = [];
    const welfares: number[] = [];

    seeds.forEach((seed, cohort) => {
      const result = rollout({
        config: input.config,
        policy,
        seed,
        weightTable: input.weightTable,
      });
      // Keys offset per cohort, so a person in one cohort is not paired with a
      // different person who happens to share their index in another.
      for (const [person, total] of welfareByPerson(result.decisions)) {
        byPerson.set(cohort * 1_000_000 + person, total);
      }
      turns += result.metrics.turns;
      availableTurns += result.metrics.availableTurns;
      offersDelivered += result.metrics.offersDelivered;
      vetoes += result.metrics.vetoes;
      for (const decision of result.decisions) {
        welfare += decision.outcome.welfare;
        if (decision.reward !== null) {
          rewards.push(decision.reward);
          welfares.push(decision.outcome.welfare);
        }
        if (decision.available) {
          agreements.push(decision.chosenOffers === decision.optimalOffers);
        }
      }
    });

    return {
      policy,
      metrics: {
        policyId: policy.id,
        policyLabel: policy.label,
        turns,
        availableTurns,
        offersDelivered,
        vetoes,
        welfarePerTurn: turns > 0 ? welfare / turns : 0,
        rewardPerDecision:
          rewards.length > 0
            ? rewards.reduce((sum, value) => sum + value, 0) / rewards.length
            : null,
        offerAgreement:
          agreements.length > 0
            ? agreements.filter(Boolean).length / agreements.length
            : null,
        rewardWelfareCorrelation: correlation(rewards, welfares),
      } satisfies RolloutMetrics,
      byPerson,
      turnsPerPerson: turns / Math.max(input.config.people * seeds.length, 1),
    };
  });

  const reference = results.find((entry) => entry.policy.id === referenceId);

  const rows: ComparisonRow[] = results.map((entry) => {
    if (!reference || entry.policy.id === referenceId) {
      return { ...entry.metrics, liftPerTurn: null, liftStdErr: null, liftStdErrs: null };
    }
    const paired = pairedDifference(entry.byPerson, reference.byPerson);
    // Per-person totals divided by turns per person, so the lift is on the same
    // scale as `welfarePerTurn` and the two columns can be read together.
    const scale = Math.max(entry.turnsPerPerson, 1);
    return {
      ...entry.metrics,
      liftPerTurn: paired.mean / scale,
      liftStdErr: paired.stdErr / scale,
      liftStdErrs: paired.stdErr > 0 ? paired.mean / paired.stdErr : null,
    };
  });

  return {
    referenceId,
    rows,
    byPerson: new Map(results.map((entry) => [entry.policy.id, entry.byPerson])),
  };
}

/**
 * One policy against another, paired per person.
 *
 * The number the headline claim is made of. Reported in standard errors as
 * well as in welfare, because "beats" without an error bar is a statement
 * about one cohort's draw.
 */
export function pairwise(
  comparison: Comparison,
  aId: string,
  bId: string,
): { mean: number; stdErr: number; stdErrs: number | null; n: number } {
  const a = comparison.byPerson.get(aId);
  const b = comparison.byPerson.get(bId);
  if (!a || !b) throw new Error(`no per-person welfare for "${aId}" or "${bId}"`);
  const paired = pairedDifference(a, b);
  return {
    ...paired,
    stdErrs: paired.stdErr > 0 ? paired.mean / paired.stdErr : null,
  };
}

/** The three baselines the learned policy has to beat. Named once so the CLI
 * and the CI assertions cannot check different sets. */
export const BASELINE_IDS = [NEVER_OFFER.id, ALWAYS_OFFER.id, UNIFORM_RANDOM.id] as const;

/**
 * The standard table: the three baselines, the reference point, and the learned
 * policy both as it would be served and taken greedily.
 *
 * Assembled here rather than at each caller so the CLI and the CI assertions
 * compare exactly the same set — the same reason the retrieval suite keeps its
 * threshold candidates in one place.
 */
export function standardPolicies(
  params: PolicyParams,
  config: WorldConfig,
  options: { samplingDraws?: number } = {},
): SimPolicy[] {
  return [
    NEVER_OFFER,
    ALWAYS_OFFER,
    UNIFORM_RANDOM,
    thompsonPolicy(params, config, { draws: options.samplingDraws }),
    greedyPolicy(params),
    ORACLE,
  ];
}

/** Looks a row up by policy id. The table is small and ordered, but reading it
 * positionally in an assertion is how a reordered table starts passing for the
 * wrong reason. */
export function row(comparison: Comparison, policyId: string): ComparisonRow {
  const found = comparison.rows.find((entry) => entry.policyId === policyId);
  if (!found) throw new Error(`no comparison row for policy "${policyId}"`);
  return found;
}
