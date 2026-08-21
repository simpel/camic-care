/**
 * What a retrieval run summarises to, and what gets stored.
 *
 * Exists because there are two entry points — the CLI (`run.ts`) and
 * `/api/admin/evals/retrieval/run` — and the README's promise that they "cannot
 * report different numbers for the same database" only held for the metrics.
 * Everything around them was duplicated: each had its own copy of the sweep
 * candidate arrays and its own hand-written `prisma.retrievalEvalRun.create`
 * payload, and the two payloads had already diverged (the route stored
 * `gateViolation` per case, the CLI didn't). A stored run is the only record of
 * a calibration decision, so which entry point wrote it should not change what
 * it contains.
 */
import type { Prisma, SuggestionPolicy } from "@repo/db";
import { TECHNIQUE_EMBEDDING_MODEL_ID } from "@repo/ai/technique-embedding";
import {
  computeMetrics,
  recommendGateBar,
  recommendThreshold,
  sweepGateBar,
  sweepThresholds,
  GATE_BAR_CANDIDATES,
  THRESHOLD_CANDIDATES,
  type CalibrationPoint,
} from "./metrics";
import type { GateBarPoint, RetrievalCaseOutcome, RetrievalMetrics } from "./types";

export type RetrievalRunSummary = {
  metrics: RetrievalMetrics;
  /** Both sweeps in full, since the recommendation on its own is a conclusion
   * with its reasoning discarded — and the reasoning is the part someone tuning
   * a threshold has to agree with before changing it. */
  thresholdSweep: CalibrationPoint[];
  gateSweep: GateBarPoint[];
  recommendedThreshold: CalibrationPoint | null;
  recommendedGateBar: GateBarPoint | null;
};

/**
 * Metrics plus both sweeps, from one pass's outcomes.
 *
 * Costs nothing beyond the run that already happened: every sweep reads the
 * per-case scores recorded at the floor, so no case is re-queried and nothing is
 * re-embedded.
 */
export function summariseRetrievalRun(outcomes: RetrievalCaseOutcome[]): RetrievalRunSummary {
  const thresholdSweep = sweepThresholds(outcomes, THRESHOLD_CANDIDATES);
  const gateSweep = sweepGateBar(outcomes, GATE_BAR_CANDIDATES);

  return {
    metrics: computeMetrics(outcomes),
    thresholdSweep,
    gateSweep,
    recommendedThreshold: recommendThreshold(thresholdSweep),
    recommendedGateBar: recommendGateBar(gateSweep),
  };
}

/**
 * The `prisma.retrievalEvalRun.create` payload for a finished run.
 *
 * Stores the sweeps rather than the recommended values. The recommendation is a
 * function of the sweep and of how the trade-off is currently judged — weighting
 * wrongly-empty double, choosing the gate bar lexicographically — and those
 * rules will change. Re-deriving on read means such a change applies to every
 * run already recorded, instead of leaving a column of conclusions reached under
 * rules nobody can reconstruct.
 */
export function retrievalRunCreateData({
  outcomes,
  summary,
  policy,
  startedAt,
  finishedAt = new Date(),
}: {
  outcomes: RetrievalCaseOutcome[];
  summary: RetrievalRunSummary;
  policy: SuggestionPolicy;
  startedAt: Date;
  finishedAt?: Date;
}): Prisma.RetrievalEvalRunCreateInput {
  const { metrics, thresholdSweep, gateSweep } = summary;

  return {
    embeddingModel: TECHNIQUE_EMBEDDING_MODEL_ID,
    minMatchSimilarity: policy.minMatchSimilarity,
    // The gate bar too, not just the match threshold. `gateViolations` is
    // measured against it, so a violation count stored without it can't be told
    // apart from the same run under a different bar.
    minProximity: policy.minProximity,
    policyVersion: policy.version,
    totalCases: metrics.totalCases,
    passedCases: metrics.passed,
    recallAt1: metrics.recallAt1,
    recallAt5: metrics.recallAt5,
    mrr: metrics.mrr,
    meanTopScore: metrics.meanTopScore,
    tierViolations: metrics.tierViolations,
    durationViolations: metrics.durationViolations,
    forbiddenHits: metrics.forbiddenHits,
    gateViolations: metrics.gateViolations,
    thresholdSweep: thresholdSweep as unknown as Prisma.InputJsonValue,
    gateSweep: gateSweep as unknown as Prisma.InputJsonValue,
    startedAt,
    finishedAt,
    results: {
      create: outcomes.map((outcome) => ({
        caseId: outcome.case.id,
        register: outcome.case.register,
        utterance: outcome.case.utterance,
        acceptable: outcome.case.acceptable,
        returnedSlugs: outcome.returnedSlugs,
        firstAcceptableRank: outcome.firstAcceptableRank,
        topScore: outcome.topScore,
        bestProximity: outcome.bestProximity,
        tierViolation: outcome.tierViolation,
        durationViolation: outcome.durationViolation,
        forbiddenHit: outcome.forbiddenHit,
        gateViolation: outcome.gateViolation,
        passed: outcome.passed,
      })),
    },
  };
}
