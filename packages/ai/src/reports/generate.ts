import { prisma } from "@repo/db";
import { analyzeSessions, resolveProfileId, type SessionsAnalysis } from "@repo/db/queries";
import { z } from "zod";
import {
  getInsight,
  INSIGHT_LEARN_SLUGS,
  topRecommendedTechniques,
  type TechniqueEffectiveness,
} from "../insights";
import { runGenerateObject, type Defer } from "../run-llm";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Same 90-day window used by the insights_get chat tool (packages/ai/src/insights/
 * page.tsx). Reports read the same cached Insight rows that page
 * reads rather than recomputing on a report-period-specific window, so a
 * dashboard view and a report generated the same week are grounded in the
 * same numbers, and a report generation doesn't force an extra LLM call
 * beyond whatever `getInsight`'s normal cache/entitlement rules already
 * decide.
 */
const INSIGHTS_WINDOW_DAYS = 90;

export type ReportCadence = "weekly" | "monthly";

const ReportSectionSchema = z.object({
  heading: z.string().min(1),
  body: z.string().min(1),
  learnSlug: z.string().optional(),
});

const ReportContentSchema = z.object({
  subject: z.string().min(1),
  greeting: z.string().min(1),
  sections: z.array(ReportSectionSchema).min(3).max(5),
  encouragement: z.string().min(1),
});

export type ReportSection = z.infer<typeof ReportSectionSchema>;
export type ReportContent = z.infer<typeof ReportContentSchema>;

/** The only /learn slugs a section's `learnSlug` is allowed to point at —
 * the same slugs surfaced as "how this works" links on the insight cards
 * (see packages/ai/src/insights/kinds.ts). Anything else the model
 * produces is stripped rather than trusted, since it's not a documented
 * article. */
const ALLOWED_LEARN_SLUGS = new Set(Object.values(INSIGHT_LEARN_SLUGS).flat());

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Human-readable label for a report's period, used both in the prompt and
 * (via the cron route) as the eyebrow line in the email itself — e.g.
 * "the week of 2026-07-13 through 2026-07-20" or "June 2026".
 */
export function formatPeriodLabel(cadence: ReportCadence, periodStart: Date, periodEnd: Date): string {
  if (cadence === "weekly") {
    // periodEnd is an exclusive boundary (the following Monday) — display
    // the last day actually covered instead, so the range reads inclusive.
    const lastInclusiveDay = new Date(periodEnd.getTime() - DAY_MS);
    return `the week of ${isoDay(periodStart)} through ${isoDay(lastInclusiveDay)}`;
  }
  return `${periodStart.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}`;
}

/**
 * Everything the model is allowed to ground the report in, serialized as
 * compact JSON right into the prompt. Deliberately just the raw insight
 * payloads and window stats — no free text, no PII — since those payloads
 * are themselves already produced under the "address the user only as 'the
 * user'" / no-name rule the insight compute pipelines follow.
 */
type GroundingData = {
  period: { cadence: ReportCadence; start: string; end: string };
  windowStats: SessionsAnalysis;
  themes: unknown;
  effectiveness: unknown;
  patterns: unknown;
  /** The single best-supported technique to actively suggest again (same
   * "not low-confidence, actually helped" filter as the chat opening
   * line — see `topRecommendedTechniques`), so the report's lead can
   * surface it without re-deriving it from the raw `effectiveness` stats
   * itself. Null when nothing currently qualifies. */
  topTechnique: TechniqueEffectiveness | null;
};

function buildPrompt(cadence: ReportCadence, periodStart: Date, periodEnd: Date, data: GroundingData): string {
  const periodLabel = formatPeriodLabel(cadence, periodStart, periodEnd);
  const allowedSlugsList = [...ALLOWED_LEARN_SLUGS].join(", ");

  return [
    `You are writing a ${cadence} progress report email for a user of a self-guided ` +
      `therapy-technique app, covering ${periodLabel}. The report is a reflective, ` +
      `supportive recap of their own activity and computed patterns — not therapy, and ` +
      `not a diagnosis.`,
    "",
    "Ground every claim ONLY in the JSON data below. Do not invent numbers, themes, or " +
      "events that aren't in it. If a section of the data is null or empty, either skip " +
      "the topic it would have covered or say plainly that there isn't enough data yet — " +
      "never fill the gap with a guess.",
    "",
    "Data:",
    JSON.stringify(data),
    "",
    "Rules:",
    "- Never diagnose, label a condition, or suggest medication/treatment — this is a " +
      "recap of the user's own logged activity and patterns, not clinical advice.",
    '- Address the person directly as "you" — never invent or use a name.',
    "- Tone: warm, reflective, and supportive, never clinical or alarmist. Acknowledge " +
      "effort and consistency, not just outcomes.",
    "- Write 3 to 5 sections. Each needs a short heading and a body of 2-4 sentences " +
      "grounded in the data above.",
    "- A section's `learnSlug` is optional and, when set, must be exactly one of these " +
      `slugs (omit the field entirely if none fits): ${allowedSlugsList}.`,
    "- `subject` is a short, warm email subject line (no clickbait, no emoji).",
    '- `greeting` is one short sentence opening the email (e.g. "Here\'s how your last ' +
      'week went.").',
    "- If `topTechnique` is non-null, work it into the `greeting` or the opening section " +
      "— name it and note it's measurably helped before, and that it might be worth " +
      "trying again — instead of treating it as just another data point buried later. If " +
      "`topTechnique` is null, write the greeting/sections as usual with no forced mention.",
    "- `encouragement` is one closing sentence — supportive, forward-looking, grounded " +
      "in the data, not generic platitudes.",
  ].join("\n");
}

/**
 * Generates the content for one user's progress report over
 * `[periodStart, periodEnd)`. Gathers the three cached/recomputed insights
 * (subject to `getInsight`'s own entitlement + cache rules) plus basic
 * window stats via `analyzeSessions`, then makes exactly one
 * `runGenerateObject` call to turn that data into an email-ready structure.
 *
 * Returns `null` — skip, don't send — when the user logged zero session
 * summaries and zero mood check-ins in the exact period window, since
 * there's nothing to report on and no data to ground a report in.
 */
export async function generateReportContent(
  userId: string,
  cadence: ReportCadence,
  periodStart: Date,
  periodEnd: Date,
  opts?: { defer?: Defer },
): Promise<ReportContent | null> {
  const profileId = await resolveProfileId(userId);
  const periodWhere = { profileId, createdAt: { gte: periodStart, lt: periodEnd } };

  const [summaryCount, checkinCount] = await Promise.all([
    prisma.conversationSummary.count({ where: periodWhere }),
    prisma.moodCheckin.count({ where: periodWhere }),
  ]);
  if (summaryCount === 0 && checkinCount === 0) {
    return null;
  }

  // analyzeSessions windows off "now", not an arbitrary [start, end) — this
  // report pipeline only ever runs shortly after periodEnd (hourly cron
  // drain, see apps/web/app/api/cron/reports/route.ts), so windowDays here
  // closely approximates the actual period. Documented rather than exact:
  // a very delayed cron run would widen the window slightly beyond the
  // reported period.
  const windowDays = Math.max(1, Math.round((periodEnd.getTime() - periodStart.getTime()) / DAY_MS));

  const [themes, effectiveness, patterns, windowStats] = await Promise.all([
    getInsight(userId, "themes", INSIGHTS_WINDOW_DAYS, opts),
    getInsight(userId, "effectiveness", INSIGHTS_WINDOW_DAYS, opts),
    getInsight(userId, "patterns", INSIGHTS_WINDOW_DAYS, opts),
    analyzeSessions(userId, windowDays),
  ]);

  const data: GroundingData = {
    period: { cadence, start: isoDay(periodStart), end: isoDay(periodEnd) },
    windowStats,
    themes: themes?.payload ?? null,
    effectiveness: effectiveness?.payload ?? null,
    patterns: patterns?.payload ?? null,
    topTechnique: effectiveness?.payload
      ? (topRecommendedTechniques(effectiveness.payload, 1)[0] ?? null)
      : null,
  };

  const raw = await runGenerateObject({
    userId,
    feature: "report",
    schema: ReportContentSchema,
    prompt: buildPrompt(cadence, periodStart, periodEnd, data),
    defer: opts?.defer,
  });

  return {
    ...raw,
    sections: raw.sections.map((section) => ({
      ...section,
      learnSlug:
        section.learnSlug && ALLOWED_LEARN_SLUGS.has(section.learnSlug)
          ? section.learnSlug
          : undefined,
    })),
  };
}
