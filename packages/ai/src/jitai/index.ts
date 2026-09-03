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
  buildFeatures,
  intensityMismatch,
  labelFeatures,
} from "./features";
export type { Action, ActionTechnique, FeatureInput, FeatureName } from "./features";

export {
  CURRENT_REWARD_VERSION,
  REWARD_WEIGHTS,
  computeReward,
} from "./reward";
export type {
  RewardBreakdown,
  RewardInputs,
  RewardTerms,
  RewardWeights,
} from "./reward";

export {
  DecisionStateSchema,
  UNMEASURED,
  assembleState,
  offersToday,
  turnsSinceLastOffer,
} from "./state";
export type { AssembleStateInput, DecisionState, PriorDecision } from "./state";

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
  actionDistribution,
  clipDistribution,
  sampleAction,
  uninformativePrior,
} from "./thompson";
export type { ArmInput, Rng, SamplingConfig, SamplingResult } from "./thompson";

export { checkAppropriateness } from "./veto";
export type { CheckAppropriatenessInput, VetoDecision } from "./veto";

export { GENERIC_ARM, NONE_ARM, decideIntervention } from "./decide";
export type { DecideInterventionInput, DecisionOutcome } from "./decide";
