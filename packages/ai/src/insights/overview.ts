import "server-only";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { buildCorpusEntry } from "../redact";
import { runGenerateObject, type Defer } from "../run-llm";
import { buildSessionCorpus } from "./corpus";
import { DAY_MS } from "./stats";
import { OverviewInsightSchema, type OverviewInsight } from "./types";

function buildOverviewPrompt(windowDays: number, corpusLines: string[]): string {
  return [
    `Below is a redacted corpus of the user's therapy sessions and mood check-in notes from the past ${windowDays} days.`,
    "",
    "Corpus:",
    ...corpusLines,
    "",
    "Task 1 — Headline (\"How am I doing?\"): Write EXACTLY ONE clear, insightful sentence summarizing the lay of the land regarding the user's overall emotional state, mood trajectory, and key pattern. Make it empathetic, objective, and grounded in the data.",
    "",
    "Task 2 — Status Label & Tone: Give a short 2-5 word status label (e.g. \"Generally Stable with Mid-week Stress\") and set tone to one of: \"improving\", \"stable\", \"vulnerable\", \"strained\".",
    "",
    "Task 3 — Drivers (\"Why am I doing like this?\"): Provide 2-4 structured driver items explaining WHY the user feels this way:",
    "  - title: Short title of the factor",
    "  - description: 1-sentence explanation of how this influences their mood",
    "  - kind: \"stressor\" | \"stabilizer\" | \"rhythm\" | \"theme\"",
    "  - badgeText: Optional short tag (e.g. \"Main Stressor\", \"+1.4 Mood Boost\", \"Mid-week Dip\")",
    "  - source: Short source citation string explaining where in the data this comes from (e.g. \"4 mood check-ins (Wednesdays)\" or \"Session on Work Anxiety\")",
    "",
    "Task 4 — Key Takeaway: Provide a 1-sentence action-oriented takeaway or encouragement.",
    "",
    "Ground every claim strictly in the corpus. Address the person only as \"the user\" or \"you\".",
  ].join("\n");
}

export async function computeOverview(
  userId: string,
  windowDays: number,
  opts?: { defer?: Defer },
): Promise<OverviewInsight> {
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

  if (sessions.length === 0 && checkins.length === 0) {
    return {
      headline: "You're just getting started — track a few check-ins or sessions to reveal your emotional lay of the land.",
      statusLabel: "Building Baseline",
      tone: "stable",
      whyDrivers: [
        {
          title: "Initial Check-in Needed",
          description: "Log your daily mood or talk with the assistant to unlock personalized patterns.",
          kind: "rhythm",
          badgeText: "Getting Started",
        },
      ],
      keyTakeaway: "Log a check-in today to start building your personal insight trajectory.",
    };
  }

  const corpusLines = [
    ...sessions.map((s) => buildCorpusEntry(s.createdAt, s.text)),
    ...checkins
      .filter((c): c is typeof c & { note: string } => Boolean(c.note))
      .map((c) => buildCorpusEntry(c.createdAt, `Mood check-in ${c.rating}/10, note: ${c.note}`)),
  ];

  if (corpusLines.length < 2) {
    const avgRating =
      checkins.length > 0
        ? (checkins.reduce((sum, c) => sum + c.rating, 0) / checkins.length).toFixed(1)
        : "6.5";

    return {
      headline: `Over the past ${windowDays} days, your average mood baseline is ${avgRating}/10 with steady initial check-in activity.`,
      statusLabel: "Initial Baseline",
      tone: "stable",
      whyDrivers: [
        {
          title: "Consistent Check-ins",
          description: "Early tracking shows positive engagement with daily mood reflection.",
          kind: "stabilizer",
          badgeText: "Positive Habit",
        },
      ],
      keyTakeaway: "Continue logging daily check-ins to unlock deeper driver analysis.",
    };
  }

  return await runGenerateObject({
    userId,
    feature: "insight_themes",
    schema: OverviewInsightSchema,
    prompt: buildOverviewPrompt(windowDays, corpusLines),
    defer: opts?.defer,
  });
}
