import { prisma } from "../../src/index";
import { buildSessionSlug, truncateThreadTitle } from "../../src/slug";
import { ACTIVITY_PROFILES, daysAgoAt, pick, randomInt } from "./activity";
import type { SeededProfile } from "./dev-users";

type Line = { role: "user" | "assistant"; text: string };

// A handful of generic opening exchanges for a profile's main thread — the
// first thing they ever said, well before any technique session existed.
const MAIN_THREAD_EXCHANGES: Line[][] = [
  [
    { role: "user", text: "Hi, I think I'm ready to start." },
    {
      role: "assistant",
      text: "Glad you're here. What's been on your mind lately?",
    },
    {
      role: "user",
      text: "Work stress mostly, and it's been bleeding into everything else.",
    },
    {
      role: "assistant",
      text: "That makes sense — work stress rarely stays contained. We can dig into that whenever you're ready.",
    },
  ],
  [
    { role: "user", text: "Just checking in." },
    { role: "assistant", text: "Good to see you. How's this week been?" },
    { role: "user", text: "Up and down, but manageable." },
  ],
  [
    { role: "user", text: "I'm not totally sure why I signed up, honestly." },
    {
      role: "assistant",
      text: "That's a fine place to start. No pressure to have it figured out yet — what made you look today?",
    },
    { role: "user", text: "Things have felt heavier than usual lately." },
  ],
  [
    { role: "user", text: "Back again." },
    {
      role: "assistant",
      text: "Welcome back. Anything in particular on your mind, or just checking in?",
    },
  ],
];

function openerLine(technique: string, area: string): string {
  return pick([
    `Can we do a ${technique} session? Things have been rough with ${area.toLowerCase()} again.`,
    `I want to try ${technique} today.`,
    `Let's work through ${technique} — I could use it right now.`,
    `Picking back up on ${technique}.`,
    `Could we run through ${technique}? Something specific came up.`,
  ]);
}

function introLine(technique: string): string {
  return pick([
    `Good call. Let's walk through ${technique} together, one step at a time.`,
    `Okay — ${technique} it is. Tell me what's on your mind right now.`,
    `Let's get into it. What's the situation you want to look at?`,
    `Sure. Walk me through what happened.`,
  ]);
}

const USER_REFLECTIONS = [
  "Honestly my first thought was that I'd already failed before I even started.",
  "I keep replaying the conversation and cringing.",
  "My chest gets tight and I just want to leave the room.",
  "I notice I'm holding my breath a lot without realizing it.",
  "It felt smaller once I said it out loud.",
  "I don't think it's actually as bad as it felt in the moment.",
  "I've been avoiding it, which just makes it worse.",
];

const ASSISTANT_GUIDANCE = [
  "That's a really common pattern — noticing it is most of the work.",
  "What would you say to a friend who told you that?",
  "Let's slow down on that thought for a second — what's the evidence for it?",
  "That tightness is worth paying attention to. Where do you feel it most?",
  "Good noticing. That's exactly the kind of thing this is built to catch.",
  "What's a more balanced way to say that to yourself?",
];

const USER_CLOSERS = [
  "Okay, I think I can sit with that for now.",
  "That actually helps, thanks.",
  "I feel a bit more settled.",
  "I want to keep practicing this on my own.",
  "That's a good reframe, I hadn't thought of it that way.",
];

function wrapupLine(technique: string): string {
  return pick([
    `Nice work today. You worked through a real example with ${technique} start to finish.`,
    `That's a solid session — you named the thought, tested it, and landed somewhere calmer.`,
    `Good session. You've got a concrete example to reference next time this comes up.`,
  ]);
}

function outcomeSummary(technique: string, area: string): string {
  return pick([
    `Worked through a recent ${area.toLowerCase()} trigger using ${technique}. Left the session steadier.`,
    `Practiced ${technique} on a specific situation from this week; reframed the initial thought into something more balanced.`,
    `Used ${technique} to work through a stressful moment. Ended with a concrete takeaway to try next time.`,
  ]);
}

/** Builds the message transcript for one session, starting at `startAt`.
 * A completed session gets the full arc (opener → guidance → wrap-up); an
 * in-progress one stops partway through, as if the person hasn't come back
 * yet. Returns the messages plus the timestamp of the last one. */
function buildSessionMessages(
  technique: string,
  area: string,
  completed: boolean,
  startAt: Date,
): { messages: Line[]; timestamps: Date[]; lastAt: Date } {
  const lines: Line[] = [
    { role: "user", text: openerLine(technique, area) },
    { role: "assistant", text: introLine(technique) },
    { role: "user", text: pick(USER_REFLECTIONS) },
    { role: "assistant", text: pick(ASSISTANT_GUIDANCE) },
  ];
  if (completed) {
    lines.push({ role: "user", text: pick(USER_CLOSERS) });
    lines.push({ role: "assistant", text: wrapupLine(technique) });
  }

  const timestamps: Date[] = [];
  let t = startAt.getTime();
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) t += randomInt(20, 90) * 1000;
    timestamps.push(new Date(t));
  }

  return { messages: lines, timestamps, lastAt: new Date(t) };
}

export interface SeededAssistantMessage {
  profileId: string;
  createdAt: Date;
}

export interface SeededCompletedThread {
  profileId: string;
  threadId: string;
  title: string;
  summary: string;
  createdAt: Date;
}

export interface SeededSessionsResult {
  assistantMessages: SeededAssistantMessage[];
  completedThreads: SeededCompletedThread[];
}

/** Seeds a persistent main thread plus a spread of technique-scoped session
 * threads (mostly finished, the newest sometimes still in progress) for
 * every profile, volume driven by its activity archetype. Existing threads
 * for these profiles are cleared first — cascades to their messages and any
 * `app`-sourced conversation summaries, so this is safe to re-run. */
export async function seedSessions(
  profiles: SeededProfile[],
): Promise<SeededSessionsResult> {
  const techniques = await prisma.technique.findMany({
    select: { id: true, name: true, slug: true, area: { select: { name: true } } },
  });
  if (techniques.length === 0) {
    console.log("No techniques found, skipping session seed.");
    return { assistantMessages: [], completedThreads: [] };
  }

  const profileIds = profiles.map((p) => p.profileId);
  await prisma.profile.updateMany({
    where: { id: { in: profileIds } },
    data: { mainThreadId: null },
  });
  // Sessions without a thread are not covered by the cascade.
  await prisma.practiceSession.deleteMany({
    where: { profileId: { in: profileIds } },
  });
  await prisma.chatThread.deleteMany({
    where: { profileId: { in: profileIds } },
  });

  const assistantMessages: SeededAssistantMessage[] = [];
  const completedThreads: SeededCompletedThread[] = [];
  let sessionThreadCount = 0;

  for (const profile of profiles) {
    const volume = ACTIVITY_PROFILES[profile.activity];
    if (volume.sessions === 0) continue;

    // Main thread: the profile's persistent home, seeded with a short
    // opening exchange from well before their first technique session.
    const mainCreatedAt = daysAgoAt(volume.spanDays);
    const mainThread = await prisma.chatThread.create({
      data: {
        profileId: profile.profileId,
        title: "Main Chat",
        createdAt: mainCreatedAt,
        updatedAt: mainCreatedAt,
      },
    });
    await prisma.profile.update({
      where: { id: profile.profileId },
      data: { mainThreadId: mainThread.id },
    });

    const mainExchange = pick(MAIN_THREAD_EXCHANGES);
    let mainT = mainCreatedAt.getTime();
    const mainMessages = mainExchange.map((line, i) => {
      if (i > 0) mainT += randomInt(20, 90) * 1000;
      const createdAt = new Date(mainT);
      if (line.role === "assistant") {
        assistantMessages.push({ profileId: profile.profileId, createdAt });
      }
      return {
        threadId: mainThread.id,
        role: line.role,
        parts: [{ type: "text", text: line.text }],
        createdAt,
      };
    });
    await prisma.chatMessage.createMany({ data: mainMessages });
    await prisma.chatThread.update({
      where: { id: mainThread.id },
      data: { updatedAt: new Date(mainT) },
    });

    // Sessions, spread across the profile's activity span, oldest first.
    const step = volume.spanDays / volume.sessions;
    for (let i = 0; i < volume.sessions; i++) {
      const technique = pick(techniques);
      const isNewest = i === volume.sessions - 1;
      const inProgress =
        isNewest && Math.random() < (profile.activity === "new" ? 1 : 0.35);

      const daysAgo = Math.max(
        0,
        Math.round(
          volume.spanDays -
            i * step -
            randomInt(0, Math.max(1, Math.floor(step / 2))),
        ),
      );
      const startAt = daysAgoAt(daysAgo);
      const title = truncateThreadTitle(technique.name);

      const { messages, timestamps, lastAt } = buildSessionMessages(
        technique.name,
        technique.area.name,
        !inProgress,
        startAt,
      );

      const summary = inProgress
        ? null
        : outcomeSummary(technique.name, technique.area.name);
      const thread = await prisma.chatThread.create({
        data: {
          profileId: profile.profileId,
          title,
          titleRefined: true,
          createdAt: startAt,
          updatedAt: lastAt,
        },
      });
      await prisma.chatThread.update({
        where: { id: thread.id },
        data: { slug: buildSessionSlug(title, thread.id), updatedAt: lastAt },
      });
      const session = await prisma.practiceSession.create({
        data: {
          profileId: profile.profileId,
          techniqueId: technique.id,
          threadId: thread.id,
          origin: pick(["main_chat", "technique_page", "invite"] as const),
          status: inProgress ? "in_progress" : "completed",
          outcomeSummary: summary,
          startedAt: startAt,
          completedAt: inProgress ? null : lastAt,
        },
      });
      const before = randomInt(4, 9);
      await prisma.practiceRating.createMany({
        data: [
          { phase: "pre" as const, distress: before, createdAt: startAt },
          // Mostly helps, sometimes does nothing, now and then goes the other way.
          ...(inProgress
            ? []
            : [
                {
                  phase: "post" as const,
                  distress: Math.max(0, before - randomInt(-1, 4)),
                  createdAt: lastAt,
                },
              ]),
        ].map((rating) => ({
          ...rating,
          profileId: profile.profileId,
          threadId: thread.id,
          sessionId: session.id,
          techniqueId: technique.id,
        })),
      });

      await prisma.chatMessage.createMany({
        data: messages.map((line, idx) => ({
          threadId: thread.id,
          role: line.role,
          parts: [{ type: "text", text: line.text }],
          createdAt: timestamps[idx]!,
        })),
      });

      for (let idx = 0; idx < messages.length; idx++) {
        if (messages[idx]!.role === "assistant") {
          assistantMessages.push({
            profileId: profile.profileId,
            createdAt: timestamps[idx]!,
          });
        }
      }

      if (summary) {
        completedThreads.push({
          profileId: profile.profileId,
          threadId: thread.id,
          title,
          summary,
          createdAt: new Date(lastAt.getTime() + randomInt(30, 300) * 1000),
        });
      }

      sessionThreadCount += 1;
    }
  }

  console.log(
    `Seeded ${sessionThreadCount} session threads across ${profiles.length} profiles.`,
  );
  return { assistantMessages, completedThreads };
}
