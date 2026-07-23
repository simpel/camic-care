// Insights engine (@repo/ai/insights).
export { INSIGHT_KINDS, INSIGHT_LEARN_SLUGS, type InsightKind } from "./kinds";
export {
  ThemeSchema,
  TrajectoryPointSchema,
  MoodSeriesPointSchema,
  ThemesInsightSchema,
  TechniqueEffectivenessSchema,
  EffectivenessInsightSchema,
  WeekdayPatternSchema,
  TimeOfDayBucketSchema,
  TimeOfDayPatternSchema,
  EarlyWarningSchema,
  TriggerSchema,
  GoalStatusSchema,
  GoalSchema,
  PatternsInsightSchema,
  type Theme,
  type TrajectoryPoint,
  type MoodSeriesPoint,
  type ThemesInsight,
  type TechniqueEffectiveness,
  type EffectivenessInsight,
  type WeekdayPattern,
  type TimeOfDayBucket,
  type TimeOfDayPattern,
  type EarlyWarning,
  type Trigger,
  type GoalStatus,
  type Goal,
  type PatternsInsight,
} from "./types";
export {
  getInsight,
  getCachedInsight,
  type GetInsightResult,
  type InsightPayloadFor,
} from "./get-insight";
export { topRecommendedTechniques } from "./effectiveness";
export { getNormativeNotes } from "./normative-notes";
