import {
  FEATURE_COUNT,
  FEATURE_SPEC_VERSION,
  assembleTrainingRows,
  correlateProxy,
  countSkipped,
  decidePromotion,
  fitAndEvaluate,
  labelFeatures,
  readPolicyParams,
  readProxyPair,
  type OpeConfig,
  type ProxyPair,
  type ProxyVerdict,
} from "@repo/ai/jitai";
import {
  countTrainingDecisions,
  createPolicyVersion,
  getActivePolicy,
  getPolicyConfig,
  listRewardComponents,
  listTrainingDecisions,
  recordTrainingRun,
  TRAINING_ROW_LIMIT,
} from "@repo/db/queries";

/**
 * One training run: fit a candidate, estimate whether it is better, promote it
 * only if the evidence says so, and record what happened either way.
 *
 * Shared by the nightly cron and `/admin/operations`' button, deliberately —
 * the same reason `runAndPersistRetrievalEval` is shared by its cron and its
 * admin route. A button that measured something subtly different from the
 * unattended job is a button that makes the job harder to trust rather than
 * easier.
 *
 * The whole thing is one function because the steps are not independently
 * useful: a fit nobody evaluated should not be stored, and an estimate nobody
 * recorded is an estimate nobody can review. Everything decidable and
 * everything arithmetical is in `@repo/ai/jitai`, which is pure — the
 * promotion rule included, since the simulator has to run the same rule this
 * does. What is left here is reads, writes, and the order they happen in.
 */

/**
 * A fixed seed, so a run is reproducible.
 *
 * The estimator draws from posteriors to work out what a policy's action
 * probabilities would be, which makes its output stochastic. For a decision
 * that gets audited, reproducibility is worth more than fresh randomness: the
 * same rows must yield the same verdict twice, or nobody can check the verdict
 * at all. The cost is that the Monte-Carlo error becomes a fixed property of
 * this seed rather than something that averages away across runs — acceptable,
 * because it already averages across thousands of rows within a run.
 */
const TRAINING_RNG_SEED = 20260903;

/** A small deterministic generator. Deliberately not `Math.random`: see above. */
function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Names the estimator on the stored version, so a policy promoted under one
 * method stays distinguishable after the method changes. */
const OPE_ESTIMATOR = "cross-fitted doubly robust, person-clustered";

export type TrainingRunResult = {
  runId: string;
  promoted: boolean;
  reason: string;
  rowsConsidered: number;
  rowsUsed: number;
  candidatePolicyVersionId: string | null;
  /** The proximity proxy's verdict, so the cron's log line and the admin
   * button's response both carry it without re-reading the run. */
  proxyVerdict: ProxyVerdict;
};

export async function runPolicyTraining(now = new Date()): Promise<TrainingRunResult> {
  const startedAt = now;

  const [config, activePolicy] = await Promise.all([getPolicyConfig(), getActivePolicy()]);

  // A run with nothing in service has nothing to compare against, and
  // promoting into an empty slot on an unevaluated estimate is exactly the
  // move this whole apparatus exists to prevent. The seed migration creates
  // the starting policy, so this is a broken database rather than a new one.
  if (!activePolicy) {
    const run = await recordTrainingRun({
      featureSpecVersion: config.featureSpecVersion,
      rewardVersion: config.rewardVersion,
      rowsConsidered: 0,
      rowsUsed: 0,
      rowsSkipped: 0,
      clusters: 0,
      learningEnabled: config.learningEnabled,
      promoted: false,
      blockingReason:
        "No active policy to compare against. Nothing is in service, so there is no " +
        "baseline a candidate could be shown to beat — and promoting into an empty slot " +
        "on an unevaluated estimate is the move this check exists to prevent.",
      startedAt,
      finishedAt: new Date(),
    });
    return {
      runId: run.id,
      promoted: false,
      reason: "no active policy",
      rowsConsidered: 0,
      rowsUsed: 0,
      candidatePolicyVersionId: null,
      proxyVerdict: "insufficient",
    };
  }

  // The versions the run trains under come from the config, not from the active
  // policy: the config is the statement of what the system is *currently*
  // specified to do, and a policy still serving under an older spec is exactly
  // the case a promotion should be able to fix.
  const versions = {
    featureSpecVersion: config.featureSpecVersion,
    rewardVersion: config.rewardVersion,
  };

  const [rowsConsidered, decisions, rewardComponents] = await Promise.all([
    countTrainingDecisions({ ...versions, now }),
    listTrainingDecisions({ ...versions, now }),
    // The proximity proxy's kill condition. Read here rather than in a job of
    // its own because this is the run an operator already reads to find out
    // whether the learner is working, and a check that lives somewhere nobody
    // looks is a check nobody performs. It costs one indexed read.
    listRewardComponents({ rewardVersion: versions.rewardVersion, now }),
  ]);

  const proxyPairs = rewardComponents
    .map(readProxyPair)
    .filter((pair): pair is ProxyPair => pair !== null);
  const proxy = correlateProxy(proxyPairs);

  const assembled = assembleTrainingRows(decisions);
  const assemblySkipped = countSkipped(assembled.skipped);

  const opeConfig: OpeConfig = {
    propensityFloor: config.propensityFloor,
    propensityCeiling: config.propensityCeiling,
    // The estimate has to be of the policy as it would actually be served —
    // the exploration setting included, since the same parameters served with
    // a wider draw are a different policy with a different value.
    explorationTemper: config.explorationTemper,
  };
  const activeParams = readPolicyParams(activePolicy.params, FEATURE_COUNT);

  const evaluated =
    assembled.rows.length > 0
      ? fitAndEvaluate({
          rows: assembled.rows,
          activeParams,
          config: opeConfig,
          rng: seededRng(TRAINING_RNG_SEED),
        })
      : null;

  // Written whichever way the decision goes: the candidate is the evidence for
  // a promotion and the record of what was rejected, and a shadow version
  // serves nothing until `activatePolicyVersion` says otherwise.
  let candidatePolicyVersionId: string | null = null;
  if (evaluated) {
    const created = await createPolicyVersion({
      kind: "thompson_linear",
      ...versions,
      params: {
        mean: evaluated.fit.mean,
        stddev: evaluated.fit.stddev,
        // Stored alongside, for a person reading a policy row rather than a
        // program: thirty-five bare numbers are unreadable, and the same thirty
        // five against `FEATURE_NAMES` are the whole story of what was learned.
        labelled: labelFeatures(evaluated.fit.mean),
        noiseStddev: evaluated.fit.noiseStddev,
      },
      trainedFrom: decisions.at(-1)?.createdAt ?? null,
      trainedTo: decisions[0]?.createdAt ?? null,
      trainedRows: evaluated.ope.rowsUsed,
      opeEstimate: evaluated.ope.candidate.estimate,
      opeStdErr: evaluated.ope.candidate.stdErr,
      opeEstimator: OPE_ESTIMATOR,
      notes:
        `Fitted on ${evaluated.ope.rowsUsed} matured decisions from ` +
        `${evaluated.ope.diagnostics.clusters} people, in-sample RMSE ` +
        `${evaluated.fit.rmse.toFixed(4)} against an estimated noise of ` +
        `${evaluated.fit.noiseStddev.toFixed(4)}.`,
    });
    candidatePolicyVersionId = created.id;
  }

  const decision = decidePromotion({
    learningEnabled: config.learningEnabled,
    rowsUsed: evaluated?.ope.rowsUsed ?? 0,
    clusters: evaluated?.ope.diagnostics.clusters ?? 0,
    minTrainingRows: config.minTrainingRows,
    // The candidate is fitted under the config's versions by construction, so
    // these agree unless the config moved mid-run. Passed rather than assumed
    // because that is a real race — a migration landing during a run — and the
    // refusal is cheaper than the wrong promotion.
    candidateFeatureSpecVersion: versions.featureSpecVersion,
    candidateRewardVersion: versions.rewardVersion,
    configFeatureSpecVersion: config.featureSpecVersion,
    configRewardVersion: config.rewardVersion,
    differenceEstimate: evaluated?.ope.difference.estimate ?? null,
    differenceStdErr: evaluated?.ope.difference.stdErr ?? null,
    promotionMarginStdErrs: config.promotionMarginStdErrs,
    effectiveSampleSize: evaluated?.ope.diagnostics.effectiveSampleSize ?? 0,
  });

  const finishedAt = new Date();

  // One write, not two. The promotion and the row justifying it go into the
  // same transaction — see `recordTrainingRun`'s `activatePolicyVersionId` for
  // why both orders of two separate writes leave an unrecoverable record.
  const run = await recordTrainingRun({
    ...versions,
    rowsConsidered,
    rowsUsed: evaluated?.ope.rowsUsed ?? 0,
    rowsSkipped: assemblySkipped + (evaluated?.ope.rowsSkipped ?? 0),
    clusters: evaluated?.ope.diagnostics.clusters ?? 0,
    candidatePolicyVersionId,
    activePolicyVersionId: activePolicy.id,
    candidateEstimate: evaluated?.ope.candidate.estimate ?? null,
    candidateStdErr: evaluated?.ope.candidate.stdErr ?? null,
    activeEstimate: evaluated?.ope.active.estimate ?? null,
    activeStdErr: evaluated?.ope.active.stdErr ?? null,
    differenceEstimate: evaluated?.ope.difference.estimate ?? null,
    differenceStdErr: evaluated?.ope.difference.stdErr ?? null,
    marginStdErrs: decision.marginStdErrs,
    learningEnabled: config.learningEnabled,
    promoted: decision.promote,
    // The database refuses a non-promoting run with no reason. Both guards
    // exist on purpose: this one explains, that one enforces.
    blockingReason: decision.promote ? null : decision.reason,
    diagnostics: {
      ...(evaluated?.ope.diagnostics ?? {}),
      // Why rows never reached the estimator, by reason. Enumerated rather
      // than summed because only some of these are bugs: `incomplete` is an
      // ordinary consequence of accrual, and the rest are not.
      assemblySkipped: assembled.skipped,
      rowLimit: TRAINING_ROW_LIMIT,
      // Whether the cap bit. A run that trained on exactly the limit trained on
      // a truncated window, and the promotion it justified was about the recent
      // past rather than the whole of it.
      rowLimitReached: decisions.length >= TRAINING_ROW_LIMIT,
      featureSpecVersionInCode: FEATURE_SPEC_VERSION,
      promotionReason: decision.reason,
      // The proximity term's own audit trail. Recorded on every run, promotion
      // or not: the question "does this proxy still track relief" is about the
      // reward's definition rather than about any one candidate, and stamping
      // it here means the answer is dated and re-readable rather than a number
      // somebody computed once.
      proxyValidation: proxy,
    },
    activatePolicyVersionId:
      decision.promote && candidatePolicyVersionId ? candidatePolicyVersionId : null,
    startedAt,
    finishedAt,
  });

  return {
    runId: run.id,
    promoted: decision.promote,
    reason: decision.reason,
    rowsConsidered,
    rowsUsed: evaluated?.ope.rowsUsed ?? 0,
    candidatePolicyVersionId,
    proxyVerdict: proxy.verdict,
  };
}
