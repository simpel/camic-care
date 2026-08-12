import { z } from "zod";

/**
 * Zod schemas for the three insight payload shapes, deliberately lenient
 * where a field is LLM-produced: missing arrays default to `[]`, and
 * numeric fields the model could plausibly push slightly out of range
 * (toneScore) are clamped via `.transform` rather than rejected outright.
 * `getInsight` (./get-insight.ts) treats a schema parse failure — on a
 * cached row or freshly computed payload alike — as a cache miss, so these
 * schemas are also the source of truth for "is this payload usable".
 */

function clampedNumber(min: number, max: number) {
  return z
    .number()
    .catch(0)
    .transform((value) => Math.min(max, Math.max(min, value)));
}

// ---------------------------------------------------------------------------
// themes
// ---------------------------------------------------------------------------

export const ThemeSchema = z.object({
  label: z.string().min(1),
  description: z.string().min(1),
  sessionCount: z.number().int().min(0).catch(0),
  /** Day-granularity ISO date ("YYYY-MM-DD"), grounded in the corpus dates. */
  firstSeen: z.string().min(1),
  lastSeen: z.string().min(1),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const TrajectoryPointSchema = z.object({
  /** Monday of the ISO week, "YYYY-MM-DD". */
  weekStart: z.string().min(1),
  toneScore: clampedNumber(-1, 1),
  toneSummary: z.string().min(1),
});
export type TrajectoryPoint = z.infer<typeof TrajectoryPointSchema>;

export const MoodSeriesPointSchema = z.object({
  weekStart: z.string().min(1),
  avgRating: z.number(),
  checkinCount: z.number().int().min(0).catch(0),
});
export type MoodSeriesPoint = z.infer<typeof MoodSeriesPointSchema>;

export const ThemesInsightSchema = z.object({
  themes: z.array(ThemeSchema).default([]),
  trajectory: z.array(TrajectoryPointSchema).default([]),
  moodSeries: z.array(MoodSeriesPointSchema).default([]),
});
export type ThemesInsight = z.infer<typeof ThemesInsightSchema>;

// ---------------------------------------------------------------------------
// effectiveness
// ---------------------------------------------------------------------------

export const TechniqueEffectivenessSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  school: z.string().min(1),
  usageCount: z.number().int().min(0),
  avgMoodAfter48h: z.number().nullable(),
  baselineMood: z.number().nullable(),
  delta: z.number().nullable(),
  sampleSize: z.number().int().min(0),
  lowConfidence: z.boolean(),
});
export type TechniqueEffectiveness = z.infer<typeof TechniqueEffectivenessSchema>;

export const EffectivenessInsightSchema = z.object({
  techniques: z.array(TechniqueEffectivenessSchema).default([]),
  recommendations: z.array(z.string().min(1)).default([]),
});
export type EffectivenessInsight = z.infer<typeof EffectivenessInsightSchema>;

// ---------------------------------------------------------------------------
// patterns
// ---------------------------------------------------------------------------

export const WeekdayPatternSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  avgRating: z.number(),
  checkinCount: z.number().int().min(0).catch(0),
});
export type WeekdayPattern = z.infer<typeof WeekdayPatternSchema>;

export const TimeOfDayBucketSchema = z.enum(["morning", "afternoon", "evening", "night"]);
export type TimeOfDayBucket = z.infer<typeof TimeOfDayBucketSchema>;

export const TimeOfDayPatternSchema = z.object({
  bucket: TimeOfDayBucketSchema,
  avgRating: z.number(),
  checkinCount: z.number().int().min(0).catch(0),
});
export type TimeOfDayPattern = z.infer<typeof TimeOfDayPatternSchema>;

export const EarlyWarningSchema = z.object({
  active: z.boolean(),
  message: z.string().min(1),
});
export type EarlyWarning = z.infer<typeof EarlyWarningSchema>;

export const TriggerSchema = z.object({
  label: z.string().min(1),
  evidenceCount: z.number().int().min(1).catch(1),
});
export type Trigger = z.infer<typeof TriggerSchema>;

export const GoalStatusSchema = z.enum(["mentioned", "progressing", "achieved"]);
export type GoalStatus = z.infer<typeof GoalStatusSchema>;

export const GoalSchema = z.object({
  label: z.string().min(1),
  status: GoalStatusSchema.catch("mentioned"),
  /** Day-granularity ISO date of the most recent mention in the corpus. */
  lastMentioned: z.string().min(1),
});
export type Goal = z.infer<typeof GoalSchema>;

export const TagCorrelationSchema = z.object({
  tag: z.string().min(1),
  avgRating: z.number(),
  checkinCount: z.number().int().min(0).catch(0),
});
export type TagCorrelation = z.infer<typeof TagCorrelationSchema>;

export const PatternsInsightSchema = z.object({
  weekday: z.array(WeekdayPatternSchema).default([]),
  timeOfDay: z.array(TimeOfDayPatternSchema).default([]),
  earlyWarning: EarlyWarningSchema.nullable().default(null),
  triggers: z.array(TriggerSchema).default([]),
  goals: z.array(GoalSchema).default([]),
  tagCorrelations: z.array(TagCorrelationSchema).catch([]),
});
export type PatternsInsight = z.infer<typeof PatternsInsightSchema>;

// ---------------------------------------------------------------------------
// overview (synthesized "How am I doing?" + "Why am I like this?")
// ---------------------------------------------------------------------------

export const OverviewDriverSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  kind: z.enum(["stressor", "stabilizer", "rhythm", "theme"]),
  badgeText: z.string().optional(),
  /** Source attribution string (e.g. "4 mood check-ins (Jul 12–18)" or "Session on Work Stress") */
  source: z.string().optional(),
  sourceUrl: z.string().optional(),
});
export type OverviewDriver = z.infer<typeof OverviewDriverSchema>;

export const OverviewInsightSchema = z.object({
  /** One-sentence synthesized lay of the land answering "How am I doing?" */
  headline: z.string().min(1),
  statusLabel: z.string().min(1),
  tone: z.enum(["improving", "stable", "vulnerable", "strained"]).default("stable"),
  /** Structured drivers answering "Why am I doing like this?" */
  whyDrivers: z.array(OverviewDriverSchema).default([]),
  /** Key recommendation or takeaway */
  keyTakeaway: z.string().optional(),
});
export type OverviewInsight = z.infer<typeof OverviewInsightSchema>;

