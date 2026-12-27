import "server-only";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { z } from "zod";
import { buildCorpusEntry } from "../redact";
import { runGenerateObject, type Defer } from "../run-llm";
import { buildSessionCorpus } from "./corpus";
import { DAY_MS, average, isoWeekStart } from "./stats";
import { ThemeSchema, TrajectoryPointSchema, type MoodSeriesPoint, type ThemesInsight } from "./types";

/** Below this many sessions in the window (Claude summaries + in-app chat
 * threads, combined), there isn't enough text to responsibly extract
 * recurring themes — skip the LLM call entirely and let the caller show a
 * "not enough data yet" state. */
const MIN_SESSIONS_FOR_LLM = 2;

const LlmThemesOutputSchema = z.object({
  themes: z.array(ThemeSchema).default([]),
  trajectory: z.array(TrajectoryPointSchema).default([]),
});

function buildMoodSeries(checkins: { rating: number; createdAt: Date }[]): MoodSeriesPoint[] {
  const byWeek = new Map<string, number[]>();
  for (const checkin of checkins) {
    const week = isoWeekStart(checkin.createdAt);
    const ratings = byWeek.get(week) ?? [];
    ratings.push(checkin.rating);
    byWeek.set(week, ratings);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([weekStart, ratings]) => ({
      weekStart,
      avgRating: average(ratings) ?? 0,
      checkinCount: ratings.length,
    }));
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
    "Task 1 — Themes: Identify the 3-6 most recurring themes or topics across these " +
      "entries (e.g. a recurring worry, relationship, or situation the user keeps coming " +
      "back to). For each theme, give a short label (a few words), a one-sentence " +
      "description grounded in what's actually in the corpus, how many distinct days it " +
      "shows up on (sessionCount), and the first and last day it appears (firstSeen / " +
      "lastSeen, using the exact \"YYYY-MM-DD\" dates from the corpus). Only report themes " +
      "you can point to specific entries for — do not invent themes.",
    "",
    "Task 2 — Emotional trajectory: Group the corpus into calendar weeks (Monday-start) " +
      "and, for each week that has at least one entry, give a toneScore from -1 (very " +
      "distressed / negative tone) to 1 (very positive / settled tone) reflecting the " +
      "overall emotional tone of that week's entries, plus a one-sentence toneSummary. Use " +
      "the Monday of that week as weekStart (\"YYYY-MM-DD\"). Order weeks chronologically.",
    "",
    "Address the person only as \"the user\" — never invent or use a name. Ground every " +
      "claim in the corpus; do not speculate beyond it.",
  ].join("\n");
}

export async function computeThemes(
  userId: string,
  windowDays: number,
  opts?: { defer?: Defer },
): Promise<ThemesInsight> {
  const since = new Date(Date.now() - windowDays * DAY_MS);
  const profileId = await resolveProfileId(userId);

  const [sessions, checkins] = await Promise.all([
    buildSessionCorpus(userId, windowDays),
    prisma.moodCheckin.findMany({
      where: { profileId, createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
      select: { rating: true, note: true, createdAt: true },
    }),
  ]);

  const moodSeries = buildMoodSeries(checkins);

  if (sessions.length < MIN_SESSIONS_FOR_LLM) {
    return { themes: [], trajectory: [], moodSeries };
  }

  const corpusLines = [
    ...sessions.map((s) => buildCorpusEntry(s.createdAt, s.text)),
    ...checkins
      .filter((c): c is typeof c & { note: string } => Boolean(c.note))
      .map((c) => buildCorpusEntry(c.createdAt, `Mood check-in ${c.rating}/5, note: ${c.note}`)),
  ];

  const { themes, trajectory } = await runGenerateObject({
    userId,
    feature: "insight_themes",
    schema: LlmThemesOutputSchema,
    prompt: buildPrompt(windowDays, corpusLines),
    defer: opts?.defer,
  });

  return { themes, trajectory, moodSeries };
}
