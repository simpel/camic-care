import { prisma, type CheckinTag } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { z } from "zod";
import { buildCorpusEntry } from "../redact";
import { runGenerateObject, type Defer } from "../run-llm";
import { buildSessionCorpus } from "./corpus";
import { DAY_MS, average } from "./stats";
import {
  GoalSchema,
  TriggerSchema,
  type EarlyWarning,
  type PatternsInsight,
  type TagCorrelation,
  type TimeOfDayBucket,
  type TimeOfDayPattern,
  type WeekdayPattern,
} from "./types";

const EARLY_WARNING_WINDOW_MS = 7 * DAY_MS;
// 1-10 scale — proportionally the same threshold as the old 1-5 scale's 0.5.
const EARLY_WARNING_DROP_THRESHOLD = 1;
const EARLY_WARNING_MIN_CHECKINS_PER_SIDE = 3;

/** Below this many corpus entries (sessions — Claude summaries + in-app
 * chat threads — plus noted check-ins), there isn't enough text to
 * responsibly extract triggers/goals. */
const MIN_CORPUS_FOR_LLM = 2;

const LlmPatternsOutputSchema = z.object({
  triggers: z.array(TriggerSchema).default([]),
  goals: z.array(GoalSchema).default([]),
});

function bucketForHour(hour: number): TimeOfDayBucket {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 22) return "evening";
  return "night";
}

function computeWeekdayPatterns(checkins: { rating: number; createdAt: Date }[]): WeekdayPattern[] {
  const byWeekday = new Map<number, number[]>();
  for (const checkin of checkins) {
    const weekday = checkin.createdAt.getUTCDay();
    const ratings = byWeekday.get(weekday) ?? [];
    ratings.push(checkin.rating);
    byWeekday.set(weekday, ratings);
  }
  return [0, 1, 2, 3, 4, 5, 6]
    .map((weekday) => {
      const ratings = byWeekday.get(weekday) ?? [];
      return { weekday, avgRating: average(ratings) ?? 0, checkinCount: ratings.length };
    })
    .filter((entry) => entry.checkinCount > 0);
}

function computeTimeOfDayPatterns(checkins: { rating: number; createdAt: Date }[]): TimeOfDayPattern[] {
  const byBucket = new Map<TimeOfDayBucket, number[]>();
  for (const checkin of checkins) {
    const bucket = bucketForHour(checkin.createdAt.getUTCHours());
    const ratings = byBucket.get(bucket) ?? [];
    ratings.push(checkin.rating);
    byBucket.set(bucket, ratings);
  }
  const buckets: TimeOfDayBucket[] = ["morning", "afternoon", "evening", "night"];
  return buckets
    .map((bucket) => {
      const ratings = byBucket.get(bucket) ?? [];
      return { bucket, avgRating: average(ratings) ?? 0, checkinCount: ratings.length };
    })
    .filter((entry) => entry.checkinCount > 0);
}

export function computeTagCorrelations(
  checkins: { rating: number; tags: CheckinTag[] }[],
): TagCorrelation[] {
  const byTag = new Map<CheckinTag, number[]>();
  for (const checkin of checkins) {
    for (const tag of checkin.tags) {
      const ratings = byTag.get(tag) ?? [];
      ratings.push(checkin.rating);
      byTag.set(tag, ratings);
    }
  }
  return [...byTag.entries()]
    .map(([tag, ratings]) => ({ tag, avgRating: average(ratings) ?? 0, checkinCount: ratings.length }))
    .filter((entry) => entry.checkinCount > 0);
}

/**
 * Compares the trailing 7-day mean mood check-in rating against the 7 days
 * before that. Returns null when either side doesn't have enough check-ins
 * to say anything meaningful — not when there's simply no dip. When there
 * is enough data, `active` tells the caller whether to surface the message
 * as a banner; `message` is phrased supportively either way, never
 * clinically ("consider reaching out for support", not a diagnosis).
 */
export function computeEarlyWarning(checkins: { rating: number; createdAt: Date }[]): EarlyWarning | null {
  const now = Date.now();
  const recentSince = now - EARLY_WARNING_WINDOW_MS;
  const priorSince = now - 2 * EARLY_WARNING_WINDOW_MS;

  const recent = checkins.filter((c) => c.createdAt.getTime() >= recentSince);
  const prior = checkins.filter(
    (c) => c.createdAt.getTime() >= priorSince && c.createdAt.getTime() < recentSince,
  );

  if (
    recent.length < EARLY_WARNING_MIN_CHECKINS_PER_SIDE ||
    prior.length < EARLY_WARNING_MIN_CHECKINS_PER_SIDE
  ) {
    return null;
  }

  const recentAvg = average(recent.map((c) => c.rating))!;
  const priorAvg = average(prior.map((c) => c.rating))!;
  const drop = priorAvg - recentAvg;
  const active = drop > EARLY_WARNING_DROP_THRESHOLD;

  const message = active
    ? "Your mood check-ins this past week have been lower than the week before. It " +
      "might be a good time to consider reaching out for support — a friend, family " +
      "member, or a mental health professional."
    : "No notable dip in your recent check-ins compared to the week before.";

  return { active, message };
}

function buildPrompt(windowDays: number, corpusLines: string[]): string {
  return [
    `Below is a redacted corpus of the user's therapy sessions — saved conversation ` +
      `summaries and in-app chat conversations — plus their mood check-in notes from the ` +
      `last ${windowDays} days, one entry per line, each prefixed with the day it happened ` +
      `("YYYY-MM-DD: text"). Personal identifiers (emails, phone numbers) have already been ` +
      `stripped — do not attempt to infer names or contact info.`,
    "",
    "Corpus:",
    ...corpusLines,
    "",
    "Task 1 — Triggers: Identify recurring situations, people, or circumstances that " +
      "seem to trigger difficulty for the user (e.g. \"conflict with a coworker\", " +
      "\"late-night rumination\"). For each, give a short label and evidenceCount — how " +
      "many distinct entries support it. Only report triggers you can point to specific " +
      "entries for.",
    "",
    "Task 2 — Goals: Identify goals the user has stated in their own words (explicitly, " +
      "not inferred from general context). For each, give a short label, a status of " +
      "\"mentioned\" (stated but no visible progress yet), \"progressing\" (some evidence " +
      "of movement), or \"achieved\" (the user indicated they reached it), and " +
      "lastMentioned as the \"YYYY-MM-DD\" date of the most recent entry that references it.",
    "",
    "Address the person only as \"the user\" — never invent or use a name. Ground every " +
      "claim in the corpus; do not speculate beyond it. If there's nothing solid to " +
      "report for a task, return an empty list for it rather than guessing.",
  ].join("\n");
}

export async function computePatterns(
  userId: string,
  windowDays: number,
  opts?: { defer?: Defer },
): Promise<PatternsInsight> {
  const since = new Date(Date.now() - windowDays * DAY_MS);
  const profileId = await resolveProfileId(userId);

  const [checkins, sessions] = await Promise.all([
    prisma.moodCheckin.findMany({
      where: { profileId, createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
      select: { rating: true, note: true, tags: true, createdAt: true },
    }),
    buildSessionCorpus(userId, windowDays),
  ]);

  const weekday = computeWeekdayPatterns(checkins);
  const timeOfDay = computeTimeOfDayPatterns(checkins);
  const earlyWarning = computeEarlyWarning(checkins);
  const tagCorrelations = computeTagCorrelations(checkins);

  const corpusLines = [
    ...sessions.map((s) => buildCorpusEntry(s.createdAt, s.text)),
    ...checkins
      .filter((c): c is typeof c & { note: string } => Boolean(c.note))
      .map((c) => buildCorpusEntry(c.createdAt, `Mood check-in ${c.rating}/10, note: ${c.note}`)),
  ];

  if (corpusLines.length < MIN_CORPUS_FOR_LLM) {
    return { weekday, timeOfDay, earlyWarning, triggers: [], goals: [], tagCorrelations };
  }

  const { triggers, goals } = await runGenerateObject({
    userId,
    feature: "insight_patterns",
    schema: LlmPatternsOutputSchema,
    prompt: buildPrompt(windowDays, corpusLines),
    defer: opts?.defer,
  });

  return { weekday, timeOfDay, earlyWarning, triggers, goals, tagCorrelations };
}
