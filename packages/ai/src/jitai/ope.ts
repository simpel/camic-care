/**
 * Off-policy evaluation: would a newly fitted policy have done better than the
 * one in service?
 *
 * This is the question a promotion turns on, and it has to be answered from
 * logged data, because the alternative — serving an untested policy to find out
 * — is exactly the risk the propensity column was recorded to avoid taking.
 *
 * ## Why doubly robust
 *
 * There are two ways to estimate a policy's value from someone else's data, and
 * each fails in a different direction. **Inverse propensity scoring** reweights
 * observed rewards by how much more likely the target policy was to take the
 * action taken; it is unbiased, and its variance explodes when a target policy
 * likes an arm the logged policy rarely drew. The **direct method** fits a
 * reward model and averages its predictions; it is stable, and it is wrong by
 * however wrong the model is. The doubly-robust estimator is the direct
 * method's prediction *plus* an importance-weighted correction for the
 * prediction's error — consistent if *either* piece is right, and lower
 * variance than IPS whenever the model is any good at all. It is the standard
 * choice for exactly this decision and for exactly this reason.
 *
 * ## Why the action is the arm drawn, not the offer delivered
 *
 * A vetoed decision drew a technique arm and delivered nothing. Scoring the
 * *delivered* action would leave its probability unidentifiable: the
 * probability of delivering nothing is the probability of drawing the null arm
 * plus the probability of drawing any arm the veto would have blocked, and the
 * veto was only ever evaluated on the one arm that came up. So the policy's
 * action is the arm it drew, and the appropriateness check is part of the
 * environment that turns an arm into a reward. It is deterministic given the
 * state and the arm, and it sits downstream of the choice, which is what makes
 * that reading correct rather than merely convenient — and a vetoed row stays
 * informative: drawing that arm there consumed a slot and delivered nothing,
 * and the reward says so.
 *
 * ## Why cross-fitting, and why folds are clustered by person
 *
 * The candidate policy and the reward model are both fitted from the same rows
 * the estimate is computed on, so evaluating them in-sample would credit them
 * for fitting their own noise — the bias runs in the direction of promoting,
 * which is the direction that matters. Each fold's nuisances are therefore
 * fitted on the other folds only.
 *
 * Folds are split by *person* rather than by row. Two decisions from the same
 * conversation are not independent draws, and a model that has seen someone's
 * other turns predicts their held-out ones too well. Clustering the split
 * closes that leak, and it lets the standard error be clustered the same way,
 * which is the difference between an error bar that describes hundreds of
 * people and one that describes thousands of correlated turns.
 *
 * Pure and dependency-free apart from its siblings, so the simulator can run it
 * without a database.
 */

import { fitRewardModel, type Fit } from "./bayes";
import { actionDistribution, type ArmInput, type Rng } from "./thompson";

export type PolicyParams = {
  mean: number[];
  stddev: number[];
};

export type OpeRow = {
  /** Groups rows that are not independent of each other — the profile the
   * decision belongs to. Folds are split on this, and so is the standard
   * error. */
  clusterId: string;
  /** Every arm this decision was made over: the null arm, the generic offer,
   * and one per retrieved technique, with the feature vectors as scored at the
   * time. */
  arms: ArmInput[];
  /** The arm the serving policy drew — offered, or blocked by the
   * appropriateness check. */
  chosenId: string;
  /** The probability it was drawn with. The one column that cannot be
   * reconstructed after the fact. */
  propensity: number;
  reward: number;
};

export type OpeConfig = {
  propensityFloor: number;
  propensityCeiling: number;
  /** Passed straight to `actionDistribution`, and load-bearing: an estimate of
   * a policy served at one exploration setting says nothing about the same
   * parameters served at another. Omitted means 1, which is the sampler's own
   * default and therefore also the honest reading of a caller that has not
   * heard of tempering. */
  explorationTemper?: number;
  /** Posterior draws per arm set. Higher than the serving default: an
   * evaluation runs once a night over a few thousand rows, so the granularity
   * of the estimated distribution is worth more here than the microseconds. */
  draws?: number;
  /**
   * Ceiling on an importance weight.
   *
   * A row whose weight is 40 contributes as much as forty rows, and with a few
   * thousand rows a handful of those decide the promotion. Clipping trades a
   * little bias for a variance that a standard error can actually describe;
   * the count of clipped rows is reported, because a run where many rows hit
   * the ceiling is a run whose estimate is doing less work than it looks like.
   */
  maxWeight?: number;
  folds?: number;
  lambda?: number;
};

export type OpeDiagnostics = {
  /** Kish's effective sample size for the candidate's importance weights:
   * `(Σw)² / Σw²`. Far below `rowsUsed` means the estimate rests on a small
   * fraction of the data whatever the row count says. */
  effectiveSampleSize: number;
  weightsClipped: number;
  maxObservedWeight: number;
  /** Logged propensities in ten equal bins. Mass piled against either end is
   * the shape that makes every estimate here fragile, and it is the first
   * thing to look at when one is surprising. */
  propensityHistogram: number[];
  /** Observed mean reward by what was drawn, from the logged data alone — no
   * model, no reweighting. The sanity check that sits under everything else. */
  rewardByArm: { arm: string; rows: number; meanReward: number }[];
  /** Rows per fold, and people per fold. Wildly uneven folds mean the
   * cross-fitting is doing less than it appears to. */
  foldRows: number[];
  foldClusters: number[];
  clusters: number;
};

export type PolicyValue = {
  estimate: number;
  stdErr: number;
};

export type OpeResult = {
  candidate: PolicyValue;
  active: PolicyValue;
  /** Candidate minus active, and the standard error of *that difference*,
   * computed from per-person paired contrasts.
   *
   * Not `sqrt(seC² + seA²)`: the two policies are evaluated on the same rows,
   * so their estimates are strongly positively correlated and the shared
   * variation cancels in the difference. Combining the two standard errors
   * independently would inflate the error bar of the one quantity the
   * promotion rule reads, and a promotion rule that can never fire is a
   * learner that never learns. */
  difference: PolicyValue;
  rowsUsed: number;
  rowsSkipped: number;
  diagnostics: OpeDiagnostics;
};

const DEFAULT_DRAWS = 400;
const DEFAULT_MAX_WEIGHT = 20;
const DEFAULT_FOLDS = 5;

/** Stable, order-independent fold assignment. A person's rows must land in the
 * same fold on every run, or the estimate changes when the query does. */
function hashCluster(clusterId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < clusterId.length; i += 1) {
    hash ^= clusterId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function dot(a: number[], b: number[]): number {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) sum += a[i]! * b[i]!;
  return sum;
}

/**
 * The standard error of a mean, treating rows from one person as one
 * observation.
 *
 * Sums the influence within each cluster before taking variance across
 * clusters, so twenty turns from one person carry the weight of one person.
 * The `C/(C-1)` correction is the usual small-cluster adjustment.
 */
export function clusteredStdErr(
  values: number[],
  clusterIds: string[],
): number {
  const n = values.length;
  if (n === 0) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / n;

  const perCluster = new Map<string, number>();
  values.forEach((value, index) => {
    const key = clusterIds[index] ?? String(index);
    perCluster.set(key, (perCluster.get(key) ?? 0) + (value - mean));
  });

  const clusters = perCluster.size;
  if (clusters < 2) return 0;

  let sumSquares = 0;
  for (const deviation of perCluster.values()) sumSquares += deviation * deviation;
  const correction = clusters / (clusters - 1);
  return Math.sqrt((correction * sumSquares) / (n * n));
}

/** Per-row influence values for one target policy, used for both the estimate
 * and its standard error. */
type Influence = {
  values: number[];
  clusterIds: string[];
};

function summarise(influence: Influence): PolicyValue {
  const n = influence.values.length;
  if (n === 0) return { estimate: 0, stdErr: 0 };
  return {
    estimate: influence.values.reduce((sum, v) => sum + v, 0) / n,
    stdErr: clusteredStdErr(influence.values, influence.clusterIds),
  };
}

export type EvaluateInput = {
  rows: OpeRow[];
  /** The parameters of the policy in service, evaluated on the same rows and
   * with the same folds so the difference is paired. */
  activeParams: PolicyParams;
  config: OpeConfig;
  /** Seeded by the caller. A training run has to be reproducible: the same
   * rows must yield the same promotion decision twice. */
  rng: Rng;
};

export type EvaluateResult = {
  /** The policy to ship: fitted on every usable row, not on a fold.
   *
   * Deliberately not the thing that was evaluated. Each fold's policy was
   * fitted on four-fifths of the data, and the estimate below is the average
   * value of *that* procedure — which is the honest thing to extrapolate from,
   * and is if anything pessimistic about a policy fitted on all of it. */
  fit: Fit;
  ope: OpeResult;
};

/**
 * Fits a candidate policy and estimates its value against the active one.
 *
 * Returns `null` when there is nothing to fit — no usable rows, or too few
 * people to form folds. Null rather than a throw or a zero: "not enough
 * evidence yet" is the expected state for weeks after this ships, and it is a
 * fact the training run records rather than an error it reports.
 */
export function fitAndEvaluate(input: EvaluateInput): EvaluateResult | null {
  const { config, rng } = input;
  const folds = config.folds ?? DEFAULT_FOLDS;
  const maxWeight = config.maxWeight ?? DEFAULT_MAX_WEIGHT;
  const draws = config.draws ?? DEFAULT_DRAWS;

  // Drop rows nothing can be computed from, and count them. A propensity of
  // zero would divide by zero; a chosen arm missing from the action set means
  // the row and its candidate list disagree, which is a bug worth seeing as a
  // number rather than papering over per-row.
  const usable: (OpeRow & { chosenIndex: number })[] = [];
  let rowsSkipped = 0;
  const featureCount = input.activeParams.mean.length;
  for (const row of input.rows) {
    const chosenIndex = row.arms.findIndex((arm) => arm.id === row.chosenId);
    if (chosenIndex < 0 || !(row.propensity > 0) || !Number.isFinite(row.reward)) {
      rowsSkipped += 1;
      continue;
    }
    // Every arm has to be the width the active policy's weights expect.
    // `dot` truncates to the shorter of the two, so a vector stored under a
    // different feature specification would be scored on its first however-many
    // features and produce a plausible number from a misread vector. Counted as
    // a skip instead — the caller already filters by spec version, so a nonzero
    // count here is a bug rather than a normal state.
    if (row.arms.some((arm) => arm.features.length !== featureCount)) {
      rowsSkipped += 1;
      continue;
    }
    usable.push({ ...row, chosenIndex });
  }
  if (usable.length === 0) return null;

  const clusterFold = new Map<string, number>();
  for (const row of usable) {
    if (!clusterFold.has(row.clusterId)) {
      clusterFold.set(row.clusterId, hashCluster(row.clusterId) % folds);
    }
  }
  // Two folds is the minimum that holds anything out. Below that there is no
  // honest estimate to be had, only an in-sample one.
  const occupiedFolds = new Set(clusterFold.values()).size;
  if (occupiedFolds < 2) return null;

  const design = usable.map((row) => row.arms[row.chosenIndex]!.features);
  const targets = usable.map((row) => row.reward);

  // Shipped separately from anything evaluated — see `EvaluateResult.fit`.
  const fullFit = fitRewardModel({ design, targets, lambda: config.lambda });

  const foldRows = new Array<number>(folds).fill(0);
  const foldClusterSets = Array.from({ length: folds }, () => new Set<string>());
  usable.forEach((row) => {
    const fold = clusterFold.get(row.clusterId)!;
    foldRows[fold] = foldRows[fold]! + 1;
    foldClusterSets[fold]!.add(row.clusterId);
  });

  const candidate: Influence = { values: [], clusterIds: [] };
  const active: Influence = { values: [], clusterIds: [] };
  const paired: Influence = { values: [], clusterIds: [] };

  let weightsClipped = 0;
  let maxObservedWeight = 0;
  let sumWeights = 0;
  let sumSquareWeights = 0;

  for (let fold = 0; fold < folds; fold += 1) {
    const trainIndices: number[] = [];
    const testIndices: number[] = [];
    usable.forEach((row, index) => {
      if (clusterFold.get(row.clusterId) === fold) testIndices.push(index);
      else trainIndices.push(index);
    });
    if (testIndices.length === 0 || trainIndices.length === 0) continue;

    // One fit serves as both nuisances, because they are the same object: the
    // candidate policy *is* a posterior over reward weights, and the reward
    // model is that posterior's mean. Fitting them separately would be fitting
    // the same thing twice.
    const trained = fitRewardModel({
      design: trainIndices.map((index) => design[index]!),
      targets: trainIndices.map((index) => targets[index]!),
      lambda: config.lambda,
    });

    const candidateParams: PolicyParams = { mean: trained.mean, stddev: trained.stddev };
    const clip = {
      propensityFloor: config.propensityFloor,
      propensityCeiling: config.propensityCeiling,
      explorationTemper: config.explorationTemper,
      draws,
    };

    for (const index of testIndices) {
      const row = usable[index]!;
      const predictions = row.arms.map((arm) => dot(trained.mean, arm.features));

      const contribution = (
        params: PolicyParams,
        into: Influence,
      ): { value: number; weight: number } => {
        const distribution = actionDistribution(
          row.arms,
          { mean: params.mean, stddev: params.stddev, ...clip },
          rng,
        );
        // The direct method's term: what this policy expects here, under the
        // reward model, averaged over everything it might do.
        let expected = 0;
        for (let i = 0; i < distribution.length; i += 1) {
          expected += distribution[i]! * predictions[i]!;
        }

        const rawWeight = distribution[row.chosenIndex]! / row.propensity;
        const weight = Math.min(rawWeight, maxWeight);
        if (rawWeight > maxWeight) weightsClipped += 1;
        maxObservedWeight = Math.max(maxObservedWeight, rawWeight);

        // The correction: how wrong the reward model was about the one action
        // we actually observed, credited at this policy's relative preference
        // for having taken it.
        const residual = row.reward - predictions[row.chosenIndex]!;
        const value = expected + weight * residual;
        into.values.push(value);
        into.clusterIds.push(row.clusterId);
        return { value, weight };
      };

      const candidateTerm = contribution(candidateParams, candidate);
      const activeTerm = contribution(input.activeParams, active);

      // Weight statistics describe the candidate only: it is the policy whose
      // extrapolation from this data is in question, and the active policy's
      // weights say nothing about whether that extrapolation is supported.
      sumWeights += candidateTerm.weight;
      sumSquareWeights += candidateTerm.weight * candidateTerm.weight;

      paired.values.push(candidateTerm.value - activeTerm.value);
      paired.clusterIds.push(row.clusterId);
    }
  }

  if (candidate.values.length === 0) return null;

  const histogram = new Array<number>(10).fill(0);
  for (const row of usable) {
    const bin = Math.min(Math.floor(row.propensity * 10), 9);
    histogram[bin] = histogram[bin]! + 1;
  }

  const byArm = new Map<string, { rows: number; total: number }>();
  for (const row of usable) {
    const key = row.chosenId;
    const entry = byArm.get(key) ?? { rows: 0, total: 0 };
    entry.rows += 1;
    entry.total += row.reward;
    byArm.set(key, entry);
  }

  return {
    fit: fullFit,
    ope: {
      candidate: summarise(candidate),
      active: summarise(active),
      difference: summarise(paired),
      rowsUsed: candidate.values.length,
      rowsSkipped,
      diagnostics: {
        effectiveSampleSize:
          sumSquareWeights > 0 ? (sumWeights * sumWeights) / sumSquareWeights : 0,
        weightsClipped,
        maxObservedWeight,
        propensityHistogram: histogram,
        rewardByArm: [...byArm.entries()]
          .map(([arm, entry]) => ({
            arm,
            rows: entry.rows,
            meanReward: entry.total / entry.rows,
          }))
          .sort((a, b) => b.rows - a.rows),
        foldRows,
        foldClusters: foldClusterSets.map((set) => set.size),
        clusters: clusterFold.size,
      },
    },
  };
}

export { DEFAULT_FOLDS, DEFAULT_MAX_WEIGHT, DEFAULT_DRAWS };
