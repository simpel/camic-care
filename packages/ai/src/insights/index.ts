// Insights engine (@repo/ai/insights).
export { INSIGHT_KINDS, INSIGHT_ARTICLE_SLUGS, type InsightKind } from "./kinds";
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
  OverviewInsightSchema,
  OverviewDriverSchema,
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
  type OverviewInsight,
  type OverviewDriver,
} from "./types";
export { computeOverview } from "./overview";

export {
  refreshInsight,
  getCachedInsight,
  getCachedInsightWithMeta,
  type GetInsightResult,
  type InsightPayloadFor,
} from "./get-insight";
export { topRecommendedTechniques } from "./effectiveness";
export { getNormativeNotes } from "./normative-notes";
// The two pure-code pattern detectors, re-exported so cron-local policy
// (e.g. apps/web/app/api/cron/session-invites/detect.ts) can build on the
// same detection @repo/ai/chat's opening greeting already trusts, instead
// of reimplementing it. See docs/decisions/checkin-vs-session.md: only a
// pattern the check-ins themselves produced may invite someone into a
// session — never a schedule.
export { computeEarlyWarning, computeTagCorrelations } from "./patterns";
export {
  getCheckinTagVocabulary,
  refreshCheckinTagVocabulary,
  CHECKIN_TAG_WINDOW_DAYS,
  type CheckinTagVocabulary,
} from "./checkin-tags";
