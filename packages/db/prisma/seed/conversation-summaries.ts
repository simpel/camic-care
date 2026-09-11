import { prisma } from "../../src/index";
import { buildSessionSlug } from "../../src/slug";
import {
  type ActivityLevel,
  daysAgoAt,
  randomInt,
  sampleDistinct,
} from "./activity";
import type { SeededProfile } from "./dev-users";
import type { SeededSessionsResult } from "./sessions";

// Free-floating summaries with no local thread behind them — simulating
// recall memory saved from the Claude Desktop MCP connector rather than the
// in-app chat (source: "claude", ConversationSummary.threadId stays null).
const CLAUDE_SUMMARIES = [
  {
    title: "Working through pre-interview anxiety",
    summary:
      "We talked through racing thoughts before an upcoming job interview. Practiced box breathing and reframed a few catastrophic predictions into more balanced ones.",
  },
  {
    title: "Unpacking a conflict with a sibling",
    summary:
      "Explored a recurring argument pattern with a sibling, identified the underlying need to feel heard, and drafted a calmer way to open the next conversation.",
  },
  {
    title: "Building a wind-down routine",
    summary:
      "Discussed trouble falling asleep after late-night screen time. Landed on a short wind-down routine and a consistent bedtime to try this week.",
  },
  {
    title: "Reframing a setback at work",
    summary:
      "Processed frustration after a project was deprioritized. Used cognitive reframing to separate the outcome from personal worth, and set one small next step.",
  },
  {
    title: "Check-in on mood and energy",
    summary:
      "A general check-in on mood over the past week. Energy has been low in the mornings; agreed to track it alongside sleep for a few days.",
  },
];

// How many claude-sourced (thread-less) summaries each activity level gets,
// on top of the app-sourced ones generated from completed session threads.
const CLAUDE_SUMMARY_COUNT: Record<ActivityLevel, number> = {
  power: 3,
  moderate: 2,
  light: 1,
  new: 0,
};

/** Seeds two kinds of conversation summary per profile: one `app`-sourced
 * row per completed session thread (mirroring `saveThreadSummary`), plus a
 * few thread-less `claude`-sourced ones simulating recall memory saved via
 * the MCP connector. */
export async function seedConversationSummaries(
  profiles: SeededProfile[],
  sessions: SeededSessionsResult,
): Promise<void> {
  const profileIds = profiles.map((p) => p.profileId);
  await prisma.conversationSummary.deleteMany({
    where: { profileId: { in: profileIds } },
  });

  let count = 0;

  for (const thread of sessions.completedThreads) {
    const created = await prisma.conversationSummary.upsert({
      where: { threadId: thread.threadId },
      create: {
        profileId: thread.profileId,
        threadId: thread.threadId,
        title: thread.title,
        summary: thread.summary,
        source: "app",
        createdAt: thread.createdAt,
      },
      update: {
        title: thread.title,
        summary: thread.summary,
        createdAt: thread.createdAt,
      },
    });
    await prisma.conversationSummary.update({
      where: { id: created.id },
      data: { slug: buildSessionSlug(thread.title, created.id) },
    });
    count += 1;
  }

  for (const profile of profiles) {
    const claudeCount = CLAUDE_SUMMARY_COUNT[profile.activity];
    if (claudeCount === 0) continue;
    const picked = sampleDistinct(CLAUDE_SUMMARIES, claudeCount);

    for (const sample of picked) {
      const createdAt = daysAgoAt(randomInt(1, 30));
      const created = await prisma.conversationSummary.create({
        data: {
          profileId: profile.profileId,
          title: sample.title,
          summary: sample.summary,
          source: "claude",
          createdAt,
        },
      });
      await prisma.conversationSummary.update({
        where: { id: created.id },
        data: { slug: buildSessionSlug(sample.title, created.id) },
      });
      count += 1;
    }
  }

  console.log(
    `Seeded ${count} conversation summaries across ${profiles.length} profiles.`,
  );
}
