/**
 * The decision layer's arithmetic, with nothing server-only in it.
 *
 * Every module re-exported here is pure: no Prisma client, no Gateway call, no
 * clock, no `server-only` marker. What is deliberately *not* here is
 * `decide.ts` and `veto.ts` — the two that reach a database and a model — and
 * `retrieveCandidates`, which is SQL. Those live behind the `./jitai` barrel.
 *
 * ## Why the split exists
 *
 * Two callers need the arithmetic without the serving path, and both of them
 * break on the barrel rather than merely carrying dead weight:
 *
 * - `apps/web`'s unit tests run under a vitest that does not set the
 *   `react-server` condition, so importing the barrel fails at `decide.ts`'s
 *   `import "server-only"` — three hops from anything the test mentions.
 * - the policy simulator in `evals/src/policy/` runs the whole loop with no
 *   database and no credits, which is the only reason it can run in CI.
 *
 * Same reasoning, and the same shape, as `@repo/ai/insights/kinds` and
 * `@repo/ai/admin-image`. This replaced a narrower `./jitai/reward` subpath,
 * which existed so that `apps/web`'s reward-accrual unit tests could reach one
 * pure function without tripping the barrel's `server-only`; those tests now
 * live beside the code they test, and one pure subpath is easier to keep honest
 * than a growing set of one-module ones.
 *
 * The `./jitai` barrel re-exports all of this, so a server-side caller has one
 * import and nothing has two names.
 */

export { checkAvailability } from "./availability";
export type { AvailabilityInput, AvailabilityResult } from "./availability";

export {
  MIN_NOISE_STDDEV,
  RIDGE_LAMBDA,
  cholesky,
  fitRewardModel,
} from "./bayes";
export type { Fit, FitInput } from "./bayes";

export {
  FEATURE_COUNT,
  FEATURE_NAMES,
  FEATURE_SPEC_VERSION,
  GENERIC_ARM,
  NONE_ARM,
  buildFeatures,
  intensityMismatch,
  labelFeatures,
} from "./features";
export type { Action, ActionTechnique, FeatureInput, FeatureName } from "./features";

export { clusteredStdErr, fitAndEvaluate } from "./ope";
export type {
  EvaluateInput,
  EvaluateResult,
  OpeConfig,
  OpeDiagnostics,
  OpeResult,
  OpeRow,
  PolicyParams,
  PolicyValue,
} from "./ope";

export {
  MIN_EFFECTIVE_SAMPLE_FRACTION,
  MIN_TRAINING_CLUSTERS,
  decidePromotion,
} from "./promotion";
export type { PromotionDecision, PromotionInput } from "./promotion";

export { accrueReward, proximityDrop, relief } from "./accrual";
export type { AccrualObservations, AccrualResult } from "./accrual";

export {
  MIN_PROXY_CORRELATION,
  MIN_PROXY_PAIRS,
  correlateProxy,
  readProxyPair,
} from "./proxy";
export type { ProxyPair, ProxyValidation, ProxyVerdict } from "./proxy";

export {
  CURRENT_REWARD_VERSION,
  REWARD_WEIGHTS,
  computeReward,
} from "./reward";
export type {
  RewardBreakdown,
  RewardInputs,
  RewardMeasurements,
  RewardTerms,
  RewardWeights,
  RewardWeightTable,
} from "./reward";

export {
  DecisionStateSchema,
  UNMEASURED,
  assembleState,
  slotsSpentToday,
  turnsSinceLastSlot,
} from "./state";
export type { AssembleStateInput, DecisionState, PriorDecision } from "./state";

export {
  actionDistribution,
  clipDistribution,
  readPolicyParams,
  sampleAction,
  uninformativePrior,
} from "./thompson";
export type { ArmInput, Rng, SamplingConfig, SamplingResult } from "./thompson";

export {
  assembleTrainingRows,
  countSkipped,
  drawnArmId,
} from "./training";
export type {
  AssembleTrainingRowsResult,
  SkipReason,
  StoredDecision,
} from "./training";
