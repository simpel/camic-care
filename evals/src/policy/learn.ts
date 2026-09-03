import {
  FEATURE_COUNT,
  FEATURE_SPEC_VERSION,
  CURRENT_REWARD_VERSION,
  MIN_TRAINING_CLUSTERS,
  assembleTrainingRows,
  countSkipped,
  decidePromotion,
  fitAndEvaluate,
  uninformativePrior,
  type OpeRow,
  type PolicyParams,
  type RewardWeightTable,
  type SkipReason,
  type StoredDecision,
} from "@repo/ai/jitai/policy";
import { seededRng } from "./rng";
import { thompsonPolicy } from "./policies";
import { rollout } from "./simulate";
import type { WorldConfig } from "./world";

/**
 * The learning loop, run against the world.
 *
 * Each round is one simulated night of the real thing: serve the policy in
 * force to a fresh cohort, let the rewards mature, fit a candidate on
 * everything accumulated so far, estimate it off-policy against the one in
 * service, and promote only if `decidePromotion` says so. The estimator and
 * the rule are the production ones; nothing here decides anything.
 *
 * ## Why rows accumulate across rounds
 *
 * Because they do in production: `listTrainingDecisions` reads a 90-day window,
 * so a training run sees data logged by however many policies have served
 * inside it. That is the off-policy setting the whole estimator exists for, and
 * a simulator that refitted on one round's data at a time would be testing an
 * easier problem than the one that ships.
 *
 * ## Why the floors are the shipped floors
 *
 * `minTrainingRows` 500, `promotionMarginStdErrs` 1.0, and the hard
 * `MIN_TRAINING_CLUSTERS` of 20. Overridable, because `sweeps.ts` exists to ask
 * what happens at other values — but the defaults are the deployed numbers, so
 * an ordinary run says something about the system as configured rather than
 * about a version of it tuned to make the simulator look good.
 *
 * `learningEnabled` defaults to **true** here, which is the one deliberate
 * departure from the deployed configuration. Production has it off, and a
 * simulator that respected that would produce a run where nothing is ever
 * promoted — which is precisely the state the switch is off *in order to* get
 * evidence about.
 */

/** One night. */
export type TrainingRound = {
  round: number;
  /** Rows accumulated so far, and the ones the estimator could use. */
  rowsAccumulated: number;
  rowsUsed: number;
  clusters: number;
  skipped: Record<SkipReason, number>;
  candidateEstimate: number | null;
  activeEstimate: number | null;
  differenceEstimate: number | null;
  differenceStdErr: number | null;
  marginStdErrs: number | null;
  effectiveSampleSize: number | null;
  promoted: boolean;
  reason: string;
  /** The parameters in service while this round's data was logged, and the
   * candidate fitted from it — whether or not it was promoted.
   *
   * Both kept because the floor calibration in `sweeps.ts` needs the
   * counterfactual: a refused candidate that would have raised welfare is a
   * missed improvement, and a promoted one that lowered it is a false
   * promotion. Neither is visible from the promotion decision alone, and
   * neither is visible in production at all — which is the whole reason the
   * floors could not be calibrated before this existed. */
  activeParams: PolicyParams;
  candidateParams: PolicyParams | null;
  /** The fit's own diagnostics: estimated residual noise, and the mean
   * posterior spread across features.
   *
   * Reported because the spread is what sets how much the served policy
   * explores, and exploration under a two-offer daily budget turned out to be
   * the most expensive thing in the configuration. A number that stays flat as
   * rows accumulate is a posterior that is not learning to be confident, and
   * that is visible here and nowhere else. */
  noiseStddev: number | null;
  meanPosteriorStddev: number | null;
  /** What the policy in force during this round actually achieved in the
   * world. Reported per round so a promotion can be checked against reality:
   * a promotion followed by a fall in welfare is a false positive, and the
   * simulator is the only place that can be seen. */
  servedWelfarePerTurn: number;
};

export type LearnInput = {
  config: WorldConfig;
  seed: number;
  rounds?: number;
  minTrainingRows?: number;
  promotionMarginStdErrs?: number;
  learningEnabled?: boolean;
  weightTable?: RewardWeightTable;
  /** Posterior draws inside the estimator. The production default is 400; runs
   * in CI lower it, since the estimate only has to be good enough to rank two
   * policies and the cost is linear in this number. */
  opeDraws?: number;
  /** Posterior draws inside the serving draw. Production leaves this at the
   * sampler's own default. */
  samplingDraws?: number;
};

export type LearnResult = {
  /** The parameters in service after the last round. */
  params: PolicyParams;
  rounds: TrainingRound[];
  promotions: number;
};

/** Nights of data before the comparison.
 *
 * Six rather than four because four was not enough for the loop to converge
 * reliably: across twelve seeds a four-round run produced a policy no better
 * than staying quiet about one time in six, and the runs that failed were
 * runs where the last promotion had happened early and nothing later cleared
 * the margin. Six is where the outcome stopped depending on the seed. Worth
 * knowing as a fact about the system rather than about the simulator — it
 * says the cold start is a handful of cohort-weeks, not a day. */
const DEFAULT_ROUNDS = 6;
export { DEFAULT_ROUNDS };

const DEFAULT_MIN_TRAINING_ROWS = 500;
const DEFAULT_PROMOTION_MARGIN = 1;

/** A fixed seed for the estimator, offset per round.
 *
 * Reproducible for the same reason `train.ts` fixes its own: a promotion that
 * came out differently on a re-run could not be audited. Offset by round so
 * consecutive nights are not scoring with identical Monte-Carlo error, which
 * would correlate their verdicts.
 */
const OPE_SEED = 20260904;

export function learnPolicy(input: LearnInput): LearnResult {
  const {
    config,
    seed,
    rounds = DEFAULT_ROUNDS,
    minTrainingRows = DEFAULT_MIN_TRAINING_ROWS,
    promotionMarginStdErrs = DEFAULT_PROMOTION_MARGIN,
    learningEnabled = true,
  } = input;

  let params: PolicyParams = uninformativePrior(FEATURE_COUNT);
  const accumulated: StoredDecision[] = [];
  const history: TrainingRound[] = [];
  let promotions = 0;

  for (let round = 0; round < rounds; round += 1) {
    // Serve what is in force. A fresh cohort each round, because a night of
    // production is new conversations rather than a replay of old ones.
    const served = rollout({
      config,
      policy: thompsonPolicy(params, config, { draws: input.samplingDraws }),
      seed: seed + 10_000 * (round + 1),
      weightTable: input.weightTable,
    });
    accumulated.push(...served.training);

    const assembled = assembleTrainingRows(accumulated);
    const evaluated = evaluate({
      rows: assembled.rows,
      params,
      config,
      round,
      draws: input.opeDraws,
    });

    const decision = decidePromotion({
      learningEnabled,
      rowsUsed: evaluated?.ope.rowsUsed ?? 0,
      clusters: evaluated?.ope.diagnostics.clusters ?? 0,
      minTrainingRows,
      // No version drift is possible inside one run; passed for the same
      // reason `train.ts` passes them, which is that the refusal is cheaper
      // than the wrong promotion.
      candidateFeatureSpecVersion: FEATURE_SPEC_VERSION,
      candidateRewardVersion: CURRENT_REWARD_VERSION,
      configFeatureSpecVersion: FEATURE_SPEC_VERSION,
      configRewardVersion: CURRENT_REWARD_VERSION,
      differenceEstimate: evaluated?.ope.difference.estimate ?? null,
      differenceStdErr: evaluated?.ope.difference.stdErr ?? null,
      promotionMarginStdErrs,
      effectiveSampleSize: evaluated?.ope.diagnostics.effectiveSampleSize ?? 0,
    });

    history.push({
      round: round + 1,
      rowsAccumulated: accumulated.length,
      rowsUsed: evaluated?.ope.rowsUsed ?? 0,
      clusters: evaluated?.ope.diagnostics.clusters ?? 0,
      skipped: assembled.skipped,
      candidateEstimate: evaluated?.ope.candidate.estimate ?? null,
      activeEstimate: evaluated?.ope.active.estimate ?? null,
      differenceEstimate: evaluated?.ope.difference.estimate ?? null,
      differenceStdErr: evaluated?.ope.difference.stdErr ?? null,
      marginStdErrs: decision.marginStdErrs,
      effectiveSampleSize: evaluated?.ope.diagnostics.effectiveSampleSize ?? null,
      promoted: decision.promote,
      reason: decision.reason,
      activeParams: params,
      candidateParams: evaluated
        ? { mean: evaluated.fit.mean, stddev: evaluated.fit.stddev }
        : null,
      noiseStddev: evaluated?.fit.noiseStddev ?? null,
      meanPosteriorStddev: evaluated
        ? evaluated.fit.stddev.reduce((sum, value) => sum + value, 0) /
          evaluated.fit.stddev.length
        : null,
      servedWelfarePerTurn: served.metrics.welfarePerTurn,
    });

    if (decision.promote && evaluated) {
      params = history[history.length - 1]!.candidateParams!;
      promotions += 1;
    }
  }

  return { params, rounds: history, promotions };
}

/** Counted skips, for a caller that wants one number. Re-exported rather than
 * recomputed so the simulator and the cron report the same figure. */
export { countSkipped };

function evaluate(args: {
  rows: OpeRow[];
  params: PolicyParams;
  config: WorldConfig;
  round: number;
  draws?: number;
}) {
  if (args.rows.length === 0) return null;
  return fitAndEvaluate({
    rows: args.rows,
    activeParams: args.params,
    config: {
      propensityFloor: args.config.propensityFloor,
      propensityCeiling: args.config.propensityCeiling,
      explorationTemper: args.config.explorationTemper,
      draws: args.draws,
    },
    rng: seededRng(OPE_SEED + args.round),
  });
}

/** The people floor the promotion rule enforces, re-exported so a caller
 * sizing a cohort does not have to guess at it. */
export { MIN_TRAINING_CLUSTERS };
