import { Prisma, prisma } from "../index";
import type { DecisionAction, PolicyKind } from "../index";
import { DECISION_STATE_RETENTION_DAYS } from "./decision-points";
import { activateWithin } from "./policy-config";

/**
 * The reads and writes behind nightly policy training.
 *
 * Deliberately thin: it hands out the raw material and records what was
 * decided, and it computes nothing. The fitting, the estimator and the
 * promotion rule all live where they can be unit-tested without a database —
 * `@repo/ai/jitai`'s `bayes.ts`, `ope.ts` and `promotion.ts` — for the same
 * reason `retrieval-calibration` keeps its guardrails out of its route.
 */

/**
 * How far back a training run looks.
 *
 * Pinned to the state retention clock rather than chosen separately, because
 * a decision whose state has been purged cannot be re-featurised and is
 * therefore not a training row at all. Two windows would be two things to keep
 * in step, and the one that would drift is this one — the honest bound is
 * "as far back as the data still exists".
 */
export const TRAINING_WINDOW_DAYS = DECISION_STATE_RETENTION_DAYS;

/**
 * A ceiling on rows per run.
 *
 * At hundreds of decisions a day a full window is tens of thousands of rows,
 * each carrying a state object and a candidate list. The fit itself does not
 * care — it is one pass — but holding them all in a serverless function does.
 * Most recent first, so the cap drops the oldest rows, which is the right
 * direction: a policy fitted on a product that has since changed is worth less
 * than one fitted on last month.
 */
export const TRAINING_ROW_LIMIT = 20_000;

export type TrainingDecision = {
  id: string;
  /** Groups rows that are not independent of each other. The estimator splits
   * folds and clusters standard errors on this. */
  profileId: string;
  createdAt: Date;
  action: DecisionAction;
  /** The arm that was drawn: the technique offered, or the one a veto blocked.
   * Null on a decision that drew the null or generic arm. */
  techniqueId: string | null;
  vetoed: boolean;
  propensity: number | null;
  state: Prisma.JsonValue;
  reward: number | null;
  candidates: {
    techniqueId: string;
    features: Prisma.JsonValue;
  }[];
};

export type ListTrainingDecisionsInput = {
  /** A model is only ever fitted over rows sharing one feature spec and one
   * reward definition. Passed rather than defaulted, so the caller states which
   * pair it is training under and a mismatch is impossible to introduce by
   * forgetting. */
  featureSpecVersion: number;
  rewardVersion: number;
  now: Date;
  limit?: number;
};

/**
 * Matured decisions a policy can be fitted on.
 *
 * Four filters, and each excludes rows for a different reason worth being able
 * to name: unavailable turns had no randomization to learn from, `pending`
 * rewards would mostly measure how fast somebody taps, `void` ones are the
 * exclusions the accrual cron already counted, and a null `state` cannot be
 * turned back into a feature vector.
 */
export async function listTrainingDecisions(
  input: ListTrainingDecisionsInput,
): Promise<TrainingDecision[]> {
  const since = new Date(
    input.now.getTime() - TRAINING_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );

  return prisma.decisionPoint.findMany({
    where: {
      available: true,
      rewardStatus: "mature",
      featureSpecVersion: input.featureSpecVersion,
      rewardVersion: input.rewardVersion,
      // `DbNull` rather than `null`: on a nullable Json column a plain `null`
      // means the JSON value `null`, not an absent one.
      state: { not: Prisma.DbNull },
      createdAt: { gte: since },
    },
    orderBy: { createdAt: "desc" },
    take: input.limit ?? TRAINING_ROW_LIMIT,
    select: {
      id: true,
      profileId: true,
      createdAt: true,
      action: true,
      techniqueId: true,
      vetoed: true,
      propensity: true,
      state: true,
      reward: true,
      candidates: {
        select: { techniqueId: true, features: true },
        orderBy: { rank: "asc" },
      },
    },
  });
}

/**
 * The stored reward components of every matured decision in the window, for
 * the proximity proxy's kill condition.
 *
 * Its own read rather than a field on `listTrainingDecisions`, for two reasons.
 * That query is capped at `TRAINING_ROW_LIMIT` and carries a state object and a
 * candidate list per row, which is a lot of payload to widen for one JSON blob;
 * and the validation wants the *whole* window rather than the most recent slice
 * of it, because the pairs it needs — a session rated at both ends *and*
 * measurable turns on both sides of the outcome window — are a small fraction
 * of decisions and it will take months to accumulate enough.
 *
 * Filtered on `rewardVersion` alone, deliberately not on `featureSpecVersion`:
 * this asks whether one reward term measures what it claims to, which is a
 * question about the reward's own definition and has nothing to do with the
 * shape of the feature vector the decision was made on.
 */
export async function listRewardComponents(input: {
  rewardVersion: number;
  now: Date;
}): Promise<Prisma.JsonValue[]> {
  const since = new Date(
    input.now.getTime() - TRAINING_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );
  const rows = await prisma.decisionPoint.findMany({
    where: {
      rewardStatus: "mature",
      rewardVersion: input.rewardVersion,
      rewardComponents: { not: Prisma.DbNull },
      createdAt: { gte: since },
    },
    orderBy: { createdAt: "desc" },
    select: { rewardComponents: true },
  });
  return rows
    .map((row) => row.rewardComponents)
    .filter((components): components is Prisma.JsonValue => components !== null);
}

/** How many matured rows exist under a given pair of versions, ignoring the
 * row cap — so a run can report the size of the pool it sampled from rather
 * than the size of its sample. */
export async function countTrainingDecisions(input: {
  featureSpecVersion: number;
  rewardVersion: number;
  now: Date;
}): Promise<number> {
  const since = new Date(
    input.now.getTime() - TRAINING_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  );
  return prisma.decisionPoint.count({
    where: {
      available: true,
      rewardStatus: "mature",
      featureSpecVersion: input.featureSpecVersion,
      rewardVersion: input.rewardVersion,
      state: { not: Prisma.DbNull },
      createdAt: { gte: since },
    },
  });
}

export type CreatePolicyVersionInput = {
  kind: PolicyKind;
  featureSpecVersion: number;
  rewardVersion: number;
  params: Prisma.InputJsonValue;
  trainedFrom?: Date | null;
  trainedTo?: Date | null;
  trainedRows: number;
  opeEstimate?: number | null;
  opeStdErr?: number | null;
  opeEstimator?: string | null;
  notes: string;
};

/**
 * Writes a candidate policy, always as `shadow`.
 *
 * No parameter widens that. A version reaches service only through
 * `activatePolicyVersion`, which is one transaction that retires whatever was
 * there — so there is exactly one code path that changes what people are
 * served, and it is not this one.
 */
export async function createPolicyVersion(
  input: CreatePolicyVersionInput,
): Promise<{ id: string }> {
  return prisma.policyVersion.create({
    data: {
      kind: input.kind,
      status: "shadow",
      featureSpecVersion: input.featureSpecVersion,
      rewardVersion: input.rewardVersion,
      params: input.params,
      trainedFrom: input.trainedFrom ?? null,
      trainedTo: input.trainedTo ?? null,
      trainedRows: input.trainedRows,
      opeEstimate: input.opeEstimate ?? null,
      opeStdErr: input.opeStdErr ?? null,
      opeEstimator: input.opeEstimator ?? null,
      notes: input.notes,
    },
    select: { id: true },
  });
}

export type RecordTrainingRunInput = {
  featureSpecVersion: number;
  rewardVersion: number;
  rowsConsidered: number;
  rowsUsed: number;
  rowsSkipped: number;
  clusters: number;
  candidatePolicyVersionId?: string | null;
  activePolicyVersionId?: string | null;
  candidateEstimate?: number | null;
  candidateStdErr?: number | null;
  activeEstimate?: number | null;
  activeStdErr?: number | null;
  differenceEstimate?: number | null;
  differenceStdErr?: number | null;
  marginStdErrs?: number | null;
  learningEnabled: boolean;
  promoted: boolean;
  /** Required whenever nothing was promoted, and the database enforces that.
   * See the constraint's comment in the migration: the reason a policy has not
   * moved in three weeks is the main thing this table exists to answer. */
  blockingReason?: string | null;
  diagnostics?: Prisma.InputJsonValue | null;
  startedAt: Date;
  finishedAt: Date;
  /** Put this version into service as part of the same write.
   *
   * The promotion and the row that justifies it have to be atomic, and both
   * orders of two separate writes are wrong: promoting first can leave a
   * policy in service with nothing explaining why, and recording first can
   * leave a row claiming a promotion that never happened. Neither is
   * recoverable by reading, which is what makes this one transaction rather
   * than two calls in a careful order. */
  activatePolicyVersionId?: string | null;
};

export async function recordTrainingRun(
  input: RecordTrainingRunInput,
): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    if (input.activatePolicyVersionId) {
      await activateWithin(tx, {
        policyVersionId: input.activatePolicyVersionId,
        at: input.finishedAt,
      });
    }
    return tx.policyTrainingRun.create({
      data: {
        featureSpecVersion: input.featureSpecVersion,
        rewardVersion: input.rewardVersion,
        rowsConsidered: input.rowsConsidered,
        rowsUsed: input.rowsUsed,
        rowsSkipped: input.rowsSkipped,
        clusters: input.clusters,
        candidatePolicyVersionId: input.candidatePolicyVersionId ?? null,
        activePolicyVersionId: input.activePolicyVersionId ?? null,
        candidateEstimate: input.candidateEstimate ?? null,
        candidateStdErr: input.candidateStdErr ?? null,
        activeEstimate: input.activeEstimate ?? null,
        activeStdErr: input.activeStdErr ?? null,
        differenceEstimate: input.differenceEstimate ?? null,
        differenceStdErr: input.differenceStdErr ?? null,
        marginStdErrs: input.marginStdErrs ?? null,
        learningEnabled: input.learningEnabled,
        promoted: input.promoted,
        blockingReason: input.blockingReason ?? null,
        diagnostics: input.diagnostics ?? undefined,
        startedAt: input.startedAt,
        finishedAt: input.finishedAt,
      },
      select: { id: true },
    });
  });
}

export type TrainingRunSummary = {
  id: string;
  featureSpecVersion: number;
  rewardVersion: number;
  rowsConsidered: number;
  rowsUsed: number;
  rowsSkipped: number;
  clusters: number;
  candidatePolicyVersionId: string | null;
  activePolicyVersionId: string | null;
  candidateEstimate: number | null;
  candidateStdErr: number | null;
  activeEstimate: number | null;
  activeStdErr: number | null;
  differenceEstimate: number | null;
  differenceStdErr: number | null;
  marginStdErrs: number | null;
  learningEnabled: boolean;
  promoted: boolean;
  blockingReason: string | null;
  diagnostics: Prisma.JsonValue;
  startedAt: Date;
  finishedAt: Date | null;
};

/** Run history, newest first — what `/admin/decisions` reads. */
export async function listTrainingRuns(limit = 20): Promise<TrainingRunSummary[]> {
  return prisma.policyTrainingRun.findMany({
    orderBy: { startedAt: "desc" },
    take: limit,
  });
}
