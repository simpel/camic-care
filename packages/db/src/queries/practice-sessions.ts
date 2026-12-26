import { prisma, Prisma } from "../index";
import type { PracticeSessionOrigin, PracticeSessionStatus } from "../index";
import { MAX_DISTRESS, MIN_DISTRESS, relief } from "../constants";
import { buildSessionSlug, truncateThreadTitle } from "../slug";
import { resolveProfileId } from "./profile";
import { appendMainThreadAction } from "./sessions";
import {
  SESSION_TECHNIQUE_SUMMARY_SELECT,
  recordTechniquePractice,
  toSessionTechniqueSummary,
  type SessionTechniqueSummary,
} from "./techniques";

/**
 * The first thing on screen in a new session: the assistant's line, then the
 * 0-10 scale. Written by the app rather than asked for by the model, so the
 * "before" reading is taken every time and costs no wait.
 *
 * The scale is stored in the shape a finished `distress_rating` call has,
 * because the closing one is a real call and both are drawn by the same card.
 */
function openingParts(opener: string, sessionThreadId: string) {
  return [
    { type: "text", text: opener },
    {
      type: "tool-distress_rating",
      toolCallId: `opening-${sessionThreadId}`,
      state: "output-available",
      input: { question: OPENING_RATING_QUESTION },
      output: {
        phase: "pre",
        question: OPENING_RATING_QUESTION,
        min: MIN_DISTRESS,
        max: MAX_DISTRESS,
      },
    },
  ];
}

const OPENING_RATING_QUESTION = "First, how strong is what you're feeling right now?";

/** Where a person can start a session from. `backfill` is only ever written by
 * the migration that created the table. */
export type SessionStartOrigin = Exclude<PracticeSessionOrigin, "backfill">;

export type SessionContextInput = { brief: string; topicAt: Date };

export type StartPracticeSessionInput = {
  techniqueId: string;
  techniqueName: string;
  origin: SessionStartOrigin;
  /** The assistant's first line, stored with a new session (`openingParts`). Ignored when resuming. */
  opener: string;
  /** Only the invite path has one ready; the others attach theirs after the
   * response (`attachSessionContext`). */
  context?: SessionContextInput | null;
  /** Close an unfinished session for this technique and begin a new one. */
  fresh?: boolean;
};

export type StartedPracticeSession = {
  id: string;
  threadId: string;
  /** True when an unfinished session for this technique was handed back. */
  resumed: boolean;
};

async function findOpen(profileId: string, techniqueId: string) {
  const open = await prisma.practiceSession.findFirst({
    where: { profileId, techniqueId, status: "in_progress", threadId: { not: null } },
    select: { id: true, threadId: true },
  });
  return open?.threadId ? { id: open.id, threadId: open.threadId, resumed: true } : null;
}

/**
 * Opens a practice session, or hands back the unfinished one for the same
 * technique.
 *
 * **Only call this from a request a person made by tapping something.** No chat
 * tool may reach it: a model that can start sessions will start one in the
 * same turn it asks whether to.
 *
 * Records the practice (`TechniqueUsage`) for a new session only; a resumed one
 * was counted when it opened. That write is best-effort, since a missing
 * analytics row must never cost someone the session they just opened.
 */
export async function startPracticeSession(
  userId: string,
  input: StartPracticeSessionInput,
): Promise<StartedPracticeSession> {
  const profileId = await resolveProfileId(userId);
  const { techniqueId } = input;

  if (!input.fresh) {
    const open = await findOpen(profileId, techniqueId);
    if (open) return open;
  }

  const title = truncateThreadTitle(input.techniqueName);
  let created: { id: string; threadId: string };
  try {
    created = await prisma.$transaction(async (tx) => {
      if (input.fresh) {
        await tx.practiceSession.updateMany({
          where: { profileId, techniqueId, status: "in_progress" },
          data: { status: "completed", completedAt: new Date() },
        });
      }
      const thread = await tx.chatThread.create({
        data: { profileId, title, titleRefined: true },
        select: { id: true },
      });
      await tx.chatThread.update({
        where: { id: thread.id },
        data: { slug: buildSessionSlug(title, thread.id) },
      });
      const session = await tx.practiceSession.create({
        data: {
          profileId,
          techniqueId,
          threadId: thread.id,
          origin: input.origin,
          contextBrief: input.context?.brief ?? null,
          contextBriefTopicAt: input.context?.topicAt ?? null,
        },
        select: { id: true },
      });
      await tx.chatMessage.create({
        data: {
          threadId: thread.id,
          role: "assistant",
          parts: openingParts(input.opener, thread.id) as unknown as Prisma.InputJsonValue,
        },
      });
      return { id: session.id, threadId: thread.id };
    });
  } catch (err) {
    // The partial unique index: another tap opened it first, so join that one.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const open = await findOpen(profileId, techniqueId);
      if (open) return open;
    }
    throw err;
  }

  try {
    await recordTechniquePractice(profileId, techniqueId);
  } catch (err) {
    console.error("[sessions] failed to record technique practice", err);
  }
  return { ...created, resumed: false };
}

/** Stores the brief composed after a session opened. Set-if-null, so a late
 * write cannot reframe a session that already has one. */
export async function attachSessionContext(
  userId: string,
  sessionId: string,
  { brief, topicAt }: SessionContextInput,
): Promise<void> {
  const profileId = await resolveProfileId(userId);
  await prisma.practiceSession.updateMany({
    where: { id: sessionId, profileId, contextBrief: null },
    data: { contextBrief: brief, contextBriefTopicAt: topicAt },
  });
}

export type PracticeReading = { distress: number | null; skipped: boolean };

export type PracticeSessionDetail = {
  id: string;
  threadId: string | null;
  status: PracticeSessionStatus;
  origin: PracticeSessionOrigin;
  technique: SessionTechniqueSummary | null;
  techniqueId: string | null;
  contextBrief: string | null;
  contextBriefTopicAt: Date | null;
  outcomeSummary: string | null;
  startedAt: Date;
  completedAt: Date | null;
  pre: PracticeReading | null;
  post: PracticeReading | null;
};

const DETAIL_SELECT = {
  id: true,
  threadId: true,
  status: true,
  origin: true,
  techniqueId: true,
  technique: { select: SESSION_TECHNIQUE_SUMMARY_SELECT },
  contextBrief: true,
  contextBriefTopicAt: true,
  outcomeSummary: true,
  startedAt: true,
  completedAt: true,
  ratings: { select: { phase: true, distress: true, skipped: true } },
} satisfies Prisma.PracticeSessionSelect;

type DetailRow = Prisma.PracticeSessionGetPayload<{ select: typeof DETAIL_SELECT }>;

function toDetail({ ratings, technique, ...row }: DetailRow): PracticeSessionDetail {
  const reading = (phase: "pre" | "post"): PracticeReading | null => {
    const found = ratings.find((r) => r.phase === phase);
    return found ? { distress: found.distress, skipped: found.skipped } : null;
  };
  return {
    ...row,
    technique: technique ? toSessionTechniqueSummary(technique) : null,
    pre: reading("pre"),
    post: reading("post"),
  };
}

export async function getPracticeSession(
  userId: string,
  id: string,
): Promise<PracticeSessionDetail | null> {
  const profileId = await resolveProfileId(userId);
  const row = await prisma.practiceSession.findFirst({
    where: { id, profileId },
    select: DETAIL_SELECT,
  });
  return row ? toDetail(row) : null;
}

/** The session a thread belongs to, or null for the main thread. What a chat
 * turn uses to decide which of the two conversations it is in. */
export async function getPracticeSessionByThread(
  userId: string,
  threadId: string,
): Promise<PracticeSessionDetail | null> {
  const profileId = await resolveProfileId(userId);
  const row = await prisma.practiceSession.findFirst({
    where: { threadId, profileId },
    select: DETAIL_SELECT,
  });
  return row ? toDetail(row) : null;
}

/** An old `/sessions/{slug}` link carries the thread's slug, not the session's
 * id, so both have to keep resolving. */
export async function findPracticeSessionId(
  userId: string,
  idOrSlug: string,
): Promise<string | null> {
  const profileId = await resolveProfileId(userId);
  const row = await prisma.practiceSession.findFirst({
    where: {
      profileId,
      OR: [{ id: idOrSlug }, { threadId: idOrSlug }, { thread: { slug: idOrSlug } }],
    },
    select: { id: true },
  });
  return row?.id ?? null;
}

/**
 * Closes a session, by the assistant's wrap-up or by the person ending it.
 *
 * Idempotent, and a wrap-up that arrives after a bare "End session" still
 * lands: only an outcome already recorded is protected from being replaced.
 *
 * Leaves a note of it in the main chat, so that conversation knows what
 * happened here and links back to it.
 */
export async function completePracticeSession(
  userId: string,
  id: string,
  outcomeSummary?: string | null,
): Promise<PracticeSessionDetail | null> {
  const profileId = await resolveProfileId(userId);
  const outcome = outcomeSummary?.trim() || null;
  await prisma.practiceSession.updateMany({
    where: { id, profileId, status: "in_progress" },
    data: { status: "completed", completedAt: new Date() },
  });
  if (outcome) {
    await prisma.practiceSession.updateMany({
      where: { id, profileId, outcomeSummary: null },
      data: { outcomeSummary: outcome },
    });
  }
  const session = await getPracticeSession(userId, id);
  if (session) await noteInMainThread(userId, session);
  return session;
}

/** Keyed on the session, so closing it twice (or adding its summary later)
 * updates one note. Best-effort: the session is closed either way. */
async function noteInMainThread(userId: string, session: PracticeSessionDetail): Promise<void> {
  try {
    await appendMainThreadAction(userId, {
      id: `session-note-${session.id}`,
      toolType: "tool-session_reference",
      output: {
        sessionId: session.id,
        techniqueName: session.technique?.name ?? null,
        outcomeSummary: session.outcomeSummary,
      },
    });
  } catch (err) {
    console.error("[sessions] failed to note a finished session in the main chat", err);
  }
}

export type PracticeSessionListItem = Pick<
  PracticeSessionDetail,
  "id" | "status" | "outcomeSummary" | "startedAt" | "completedAt" | "pre" | "post"
> & {
  techniqueSlug: string | null;
  techniqueName: string | null;
  /** Whether there is a transcript to read back. */
  hasTranscript: boolean;
};

export const DEFAULT_PRACTICE_SESSIONS_LIMIT = 20;
export const MAX_PRACTICE_SESSIONS_LIMIT = 200;

export async function listPracticeSessions(
  userId: string,
  {
    techniqueId,
    status,
    limit = DEFAULT_PRACTICE_SESSIONS_LIMIT,
  }: { techniqueId?: string; status?: PracticeSessionStatus; limit?: number } = {},
): Promise<PracticeSessionListItem[]> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.practiceSession.findMany({
    where: { profileId, techniqueId, status },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    take: Math.min(Math.max(limit, 1), MAX_PRACTICE_SESSIONS_LIMIT),
    select: DETAIL_SELECT,
  });
  return rows.map(toDetail).map((s) => ({
    id: s.id,
    status: s.status,
    outcomeSummary: s.outcomeSummary,
    startedAt: s.startedAt,
    completedAt: s.completedAt,
    pre: s.pre,
    post: s.post,
    techniqueSlug: s.technique?.slug ?? null,
    techniqueName: s.technique?.name ?? null,
    hasTranscript: s.threadId !== null,
  }));
}

export type PracticeStats = {
  completed: number;
  /** Sessions with a reading at both ends; the only ones an average can use. */
  rated: number;
  averageBefore: number | null;
  averageAfter: number | null;
  /** Higher is better. */
  averageRelief: number | null;
};

const mean = (values: number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;

/** Pure, so the page and the assistant describe the same numbers. */
export function summarizePractice(
  sessions: readonly Pick<PracticeSessionListItem, "status" | "pre" | "post">[],
): PracticeStats {
  const pairs = sessions.flatMap(({ pre, post }) =>
    pre?.distress != null && post?.distress != null
      ? [{ pre: pre.distress, post: post.distress }]
      : [],
  );
  return {
    completed: sessions.filter((s) => s.status === "completed").length,
    rated: pairs.length,
    averageBefore: mean(pairs.map((p) => p.pre)),
    averageAfter: mean(pairs.map((p) => p.post)),
    averageRelief: mean(
      pairs.map((p) => relief(p.pre, p.post)).filter((v): v is number => v !== null),
    ),
  };
}

export type TechniquePracticeSummary = {
  techniqueSlug: string;
  completed: number;
  lastPracticedAt: Date | null;
  openSessionId: string | null;
};

/** Per-technique practice for the techniques index, keyed by slug. */
export async function listTechniquePractice(
  userId: string,
): Promise<Map<string, TechniquePracticeSummary>> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.practiceSession.findMany({
    where: { profileId, techniqueId: { not: null } },
    orderBy: { startedAt: "desc" },
    select: { id: true, status: true, startedAt: true, technique: { select: { slug: true } } },
  });
  const bySlug = new Map<string, TechniquePracticeSummary>();
  for (const row of rows) {
    if (!row.technique) continue;
    const entry = bySlug.get(row.technique.slug) ?? {
      techniqueSlug: row.technique.slug,
      completed: 0,
      lastPracticedAt: null,
      openSessionId: null,
    };
    if (row.status === "completed") {
      entry.completed += 1;
      entry.lastPracticedAt ??= row.startedAt;
    } else {
      entry.openSessionId ??= row.id;
    }
    bySlug.set(row.technique.slug, entry);
  }
  return bySlug;
}
