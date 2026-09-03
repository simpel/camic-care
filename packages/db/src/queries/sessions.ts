import { Prisma, prisma, type SessionContextOrigin } from "../index";
import { buildSessionSlug, truncateThreadTitle } from "../slug";

/** Re-exported so callers of this layer don't have to reach past
 * `@repo/db/queries` into `@repo/db` for the enum its own inputs take — same
 * convention as `GoalSource`/`GoalStatus` in ./goals.ts. */
export type { SessionContextOrigin };
import { averageMoodRating, deriveMoodTrend, type MoodTrend } from "./checkins";
import { resolveProfileId } from "./profile";
import { recordTechniquePractice } from "./techniques";

/**
 * Where a conversation came from. A paid user can talk things through with
 * Claude (via the MCP connector, which saves ConversationSummary rows) and
 * separately in the in-app chat (which persists ChatThread/ChatMessage
 * rows). "claude" and "app" tag the two surfaces so the dashboard,
 * sessions list, and insights can present them side by side, agnostic to
 * which one produced a given session.
 */
export type SessionSource = "claude" | "app";

export const DEFAULT_SESSIONS_LIST_LIMIT = 20;
export const MAX_SESSIONS_LIST_LIMIT = 50;

export type SessionListItem = {
  id: string;
  title: string;
  /** URL-friendly identifier for /sessions/{slug}. Null only for a
   * pre-backfill legacy row — callers fall back to `id` in that case. Only
   * meaningful for a "claude" session — an "app" one links via `threadSlug`
   * instead (its own slug describes this summary row, not the live thread). */
  slug: string | null;
  createdAt: Date;
  /** Origin of the summary, so callers can route the detail link:
   * "app" summaries live behind their ChatThread, "claude" ones behind
   * the sessions page. */
  source: SessionSource;
  /** The ChatThread this summary was distilled from ("app" only), so a
   * deep-link can point at the canonical thread page instead of a
   * second identity. Null for "claude". */
  threadId: string | null;
  /** The linked ChatThread's own slug ("app" only) — the canonical URL for
   * an in-app session is the thread's slug, not this summary row's. */
  threadSlug: string | null;
};

/**
 * Lightweight index of a user's saved sessions (title + date only, no
 * summary text) so browsing many of them stays cheap. Call getSession
 * with an id for the full summary.
 */
export async function listSessions(
  userId: string,
  limit: number = DEFAULT_SESSIONS_LIST_LIMIT,
): Promise<SessionListItem[]> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.conversationSummary.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_SESSIONS_LIST_LIMIT),
    select: {
      id: true,
      title: true,
      slug: true,
      createdAt: true,
      source: true,
      threadId: true,
      thread: { select: { slug: true } },
    },
  });
  return rows.map(({ thread, ...r }) => ({
    ...r,
    source: r.source as SessionSource,
    threadSlug: thread?.slug ?? null,
  }));
}

export type SessionDetail = {
  id: string;
  title: string;
  slug: string | null;
  summary: string;
  createdAt: Date;
  /** ChatThread this came from ("app" summaries), for canonical linking.
   * Null for "claude". */
  threadId: string | null;
  /** The linked ChatThread's own slug ("app" only). */
  threadSlug: string | null;
};

export type GetSessionResult =
  | { status: "not_found" }
  | { status: "ok"; session: SessionDetail };

/**
 * Full detail for one saved session, scoped to the requesting user so an
 * id can't be used to read another user's summary.
 */
export async function getSession(
  userId: string,
  id: string,
): Promise<GetSessionResult> {
  const profileId = await resolveProfileId(userId);
  const session = await prisma.conversationSummary.findFirst({
    where: { id, profileId },
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      createdAt: true,
      threadId: true,
      thread: { select: { slug: true } },
    },
  });
  if (!session) return { status: "not_found" };

  const { thread, ...rest } = session;
  return { status: "ok", session: { ...rest, threadSlug: thread?.slug ?? null } };
}

export const DEFAULT_SUMMARY_LIMIT = 5;
export const MAX_SUMMARY_LIMIT = 20;

export type ConversationSummaryListItem = {
  id: string;
  title: string;
  slug: string | null;
  summary: string;
  createdAt: Date;
  /** ChatThread this came from ("app" summaries), so a deep-link can point
   * at the canonical thread page. Null for "claude" summaries. */
  threadId: string | null;
  /** The linked ChatThread's own slug ("app" only). */
  threadSlug: string | null;
};

export async function listConversationSummaries(
  userId: string,
  limit: number = DEFAULT_SUMMARY_LIMIT,
): Promise<ConversationSummaryListItem[]> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.conversationSummary.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_SUMMARY_LIMIT),
    select: {
      id: true,
      title: true,
      slug: true,
      summary: true,
      createdAt: true,
      threadId: true,
      thread: { select: { slug: true } },
    },
  });
  return rows.map(({ thread, ...r }) => ({ ...r, threadSlug: thread?.slug ?? null }));
}

export type SaveConversationSummaryInput = {
  title: string;
  summary: string;
  /** Which surface saved this summary. Defaults to "claude" (the MCP
   * connector); the in-app chat passes "app" so the same conversation
   * isn't double-counted against its own ChatThread in the session list. */
  source?: SessionSource;
};

export type SavedConversationSummary = {
  id: string;
  title: string;
  slug: string | null;
  summary: string;
  createdAt: Date;
};

export async function saveConversationSummary(
  userId: string,
  { title, summary, source = "claude" }: SaveConversationSummaryInput,
): Promise<SavedConversationSummary> {
  const profileId = await resolveProfileId(userId);
  const created = await prisma.conversationSummary.create({
    data: { profileId, title, summary, source },
    select: { id: true, title: true, summary: true, createdAt: true },
  });
  return prisma.conversationSummary.update({
    where: { id: created.id },
    data: { slug: buildSessionSlug(title, created.id) },
    select: { id: true, title: true, slug: true, summary: true, createdAt: true },
  });
}

/**
 * Persist the summary for one in-app ChatThread, keyed by `threadId` so it's
 * idempotent: the first writer (the in-chat save tool, or the background
 * summarizer — whichever runs first) creates it, and a later write updates
 * the same row instead of adding a second "app" session for the same
 * conversation. Always tagged source = "app".
 */
export async function saveThreadSummary(
  userId: string,
  threadId: string,
  { title, summary }: { title: string; summary: string },
): Promise<SavedConversationSummary> {
  const profileId = await resolveProfileId(userId);
  const saved = await prisma.conversationSummary.upsert({
    where: { threadId },
    create: { profileId, threadId, title, summary, source: "app" },
    update: { title, summary },
    select: { id: true, title: true, slug: true, summary: true, createdAt: true },
  });
  if (saved.slug) return saved;
  return prisma.conversationSummary.update({
    where: { id: saved.id },
    data: { slug: buildSessionSlug(title, saved.id) },
    select: { id: true, title: true, slug: true, summary: true, createdAt: true },
  });
}

/**
 * Overwrites a session thread's placeholder "{technique} session" title
 * (and slug) with a topic-derived one once the conversation has enough
 * content to name itself — see `generateSessionTitle` (`@repo/ai/chat`) for
 * the model call this persists the result of. Conditioned on `titleRefined:
 * false` in the `WHERE` clause rather than checked beforehand, so two
 * concurrent turns racing this can't both write: only the first `UPDATE`
 * matches a row and flips the flag, the second affects zero rows. Returns
 * null on that no-op (already refined, or the thread/kind no longer
 * matches) so the caller can skip logging it as a surprise.
 */
export async function refineSessionThreadTitle(
  userId: string,
  threadId: string,
  title: string,
): Promise<{ id: string; title: string; slug: string | null } | null> {
  const profileId = await resolveProfileId(userId);
  const slug = buildSessionSlug(title, threadId);
  const { count } = await prisma.chatThread.updateMany({
    where: { id: threadId, profileId, kind: "session", titleRefined: false },
    data: { title, slug, titleRefined: true },
  });
  if (count === 0) return null;
  return { id: threadId, title, slug };
}

/**
 * Cap on the sentence or two of main-thread context a session opens with
 * (`techniques_search`/`techniques_get`'s `context` argument, posted back by
 * whichever start button the user taps). A session thread carries none of
 * the parent conversation's history, so this is the only thing that crosses
 * over — and the limit is what keeps it a bridging sentence rather than the
 * whole transcript pasted into a message the session then opens on.
 */
export const MAX_SESSION_CONTEXT_LENGTH = 400;

/** Cap on a generic session's title. A short label ("Sleep grounding
 * practice"), which `truncateThreadTitle` would cut down anyway. */
export const MAX_GENERIC_SESSION_TITLE_LENGTH = 80;

/** What a generic session is called when whoever offered it didn't name it.
 * Deliberately plain: a wrong-but-specific title is worse than a vague one
 * on a thread the user has to recognize later in their session list. */
export const GENERIC_SESSION_FALLBACK_TITLE = "Practice session";

/**
 * The generic counterpart to `techniqueSessionOpener` (`./techniques.ts`):
 * the line a title-only session opens on, with no catalogue technique
 * behind it. Same contract — every entry point goes through one of these
 * two so a session's first message is always the assistant's, never a fake
 * auto-sent user turn.
 */
export function genericSessionOpener(title: string, context?: string | null): string {
  const intro = `Let's begin: ${title}.`;
  const bridge = context?.trim();
  return bridge ? `${intro} ${bridge}` : intro;
}

export type CreateSessionThreadInput = {
  parentThreadId: string;
  techniqueId?: string | null;
  techniqueName: string;
  /** Persisted as the session's first (assistant-role) message when a brand
   * new thread is created — skipped for a resumed one, since it already has
   * messages. Every session-start path passes one (see
   * techniqueSessionOpener) so the assistant's turn is always what a fresh
   * session opens on, never a fake auto-sent user message. */
  opener?: string;
  /** A context brief the caller already has in hand, written with the row at
   * creation instead of attached afterwards. Only the invite path passes one:
   * its brief was composed at *send* time (SessionInvite.contextBrief) and is
   * just being copied across, so there's nothing to wait for. The two live
   * paths compose theirs after the response, via
   * `attachSessionContextBrief` — see that function. Ignored for a resumed
   * session, which keeps the brief it opened with. */
  contextBrief?: SessionContextBriefInput | null;
};

/** A context brief and the two things needed to frame it later. Grouped so a
 * caller can't pass the text without the origin and topic age that decide how
 * it's read (see @repo/ai/chat's `buildSessionContextPrompt`). */
export type SessionContextBriefInput = {
  brief: string;
  origin: SessionContextOrigin;
  topicAt: Date;
};

export type CreatedSessionThread = {
  id: string;
  parentId: string | null;
  techniqueId: string | null;
  status: string | null;
  title: string | null;
  slug: string | null;
  /** True when this call handed back an already-open session for the same
   * technique instead of creating one (#101). Callers use it to say
   * "picking up where you left off" rather than "session started". */
  resumed: boolean;
};

/**
 * Spawns a technique-scoped session thread as a child of the caller's main
 * thread (#100/#114). `parentThreadId` is normally the closure `threadId` a
 * chat tool already has — but a turn can be continued against *any*
 * thread's id (route.ts's threadId lookup doesn't filter by kind), so this
 * re-checks ownership and kind rather than trusting the caller: sessions
 * only ever spawn off a `kind: "main"` thread, never nest under another
 * session.
 *
 * Resumable by construction (#101): an unfinished session for the same
 * technique is handed back as-is rather than replaced by a second, empty
 * one. A session the user walked away from stays `in_progress` forever —
 * there is no abandoned state and nothing ever discards it — so "start box
 * breathing" a week later reopens the same thread, transcript intact.
 */
export async function createSessionThread(
  userId: string,
  { parentThreadId, techniqueId, techniqueName, opener, contextBrief }: CreateSessionThreadInput,
): Promise<CreatedSessionThread> {
  const profileId = await resolveProfileId(userId);

  const parent = await prisma.chatThread.findUnique({
    where: { id: parentThreadId },
    select: { profileId: true, kind: true },
  });
  if (!parent || parent.profileId !== profileId) {
    throw new Error("createSessionThread: parent thread not found for this profile");
  }
  if (parent.kind !== "main") {
    throw new Error("createSessionThread: sessions can only be started from the main thread");
  }

  const title = truncateThreadTitle(`${techniqueName} session`);

  // Scoped to the profile rather than to `parentThreadId`: the session is the
  // user's, and one main thread per profile makes the parent the same row in
  // practice anyway — matching on the profile just means a session opened
  //
  // A *generic* session has no `techniqueId` to match on, so `techniqueId:
  // null` alone would collapse every title-only session into one row: "Sleep
  // grounding practice" would resume as whatever unfinished generic thread
  // happened to exist, opener and transcript describing something else
  // entirely. Those match on their title instead, which is the only identity
  // they have.
  //
  // Title identity is deliberately imperfect: `refineSessionTitle` rewrites a
  // session's title from its own transcript after a few messages, so a
  // generic session stops being findable this way once it's underway, and
  // starting the same generic offer again then opens a second thread. That's
  // the better failure of the two — a duplicate the user can tell apart
  // beats resuming a thread that's about something else — and the
  // "Session in progress / Resume" row in the main thread stays the durable
  // way back into an older one. Technique sessions are unaffected: they match
  // on the technique, so "start box breathing" a week later reopens the same
  // thread however its title was since refined.
  const open = await prisma.chatThread.findFirst({
    where: {
      profileId,
      kind: "session",
      techniqueId: techniqueId ?? null,
      status: "in_progress",
      ...(techniqueId ? {} : { title }),
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, parentId: true, techniqueId: true, status: true, title: true, slug: true, _count: { select: { messages: true } } },
  });
  if (open) return { ...open, resumed: open._count.messages > 0 };
  const created = await prisma.chatThread.create({
    data: {
      profileId,
      kind: "session",
      parentId: parentThreadId,
      techniqueId: techniqueId ?? null,
      status: "in_progress",
      title,
      ...(contextBrief
        ? {
            contextBrief: contextBrief.brief,
            contextBriefOrigin: contextBrief.origin,
            contextBriefTopicAt: contextBrief.topicAt,
          }
        : {}),
    },
  });
  const withSlug = await prisma.chatThread.update({
    where: { id: created.id },
    data: { slug: buildSessionSlug(title, created.id) },
    select: { id: true, parentId: true, techniqueId: true, status: true, title: true, slug: true },
  });

  if (opener) {
    await prisma.chatMessage.create({
      data: {
        threadId: withSlug.id,
        role: "assistant",
        parts: [{ type: "text", text: opener }] as unknown as Prisma.InputJsonValue,
      },
    });
  }

  return { ...withSlug, resumed: false };
}

/**
 * Ensures the caller has a main thread to spawn a session off of, creating
 * a bare one (no title/slug yet — those are set lazily on its own first
 * message, same as apps/web/app/api/chat/route.ts) when the profile has
 * never sent one. Mirrors that route's get-or-create + `mainThreadId` link
 * exactly, since a session-invite click (#108) can be the very first thing
 * a brand-new account ever does in the app — there's no first chat turn to
 * have lazily created a main thread yet.
 */
async function ensureMainThreadId(userId: string): Promise<string> {
  const profileId = await resolveProfileId(userId);
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    select: { mainThreadId: true },
  });
  if (profile?.mainThreadId) return profile.mainThreadId;

  const existing = await prisma.chatThread.findFirst({
    where: { profileId, kind: "main" },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });
  const threadId =
    existing?.id ??
    (await prisma.chatThread.create({ data: { profileId, title: null, kind: "main" }, select: { id: true } })).id;

  // Set-if-null only, same convention as route.ts — never overwrites an
  // already-linked mainThreadId.
  await prisma.profile.updateMany({
    where: { id: profileId, mainThreadId: null },
    data: { mainThreadId: threadId },
  });
  return threadId;
}

export type LaunchSessionInput = {
  /** Null for a generic (title-only) session — one nothing in the catalogue
   * matched, named by whoever offered it. */
  techniqueId: string | null;
  techniqueName: string;
  opener?: string;
  /** Passed straight through to `createSessionThread` — see the field there. */
  contextBrief?: SessionContextBriefInput | null;
};

export type LaunchedSessionResult = {
  id: string;
  slug: string | null;
  /** True when an already-open session for this technique was handed back
   * instead of a new one (#101, via createSessionThread). */
  resumed: boolean;
};

/**
 * Starts (or resumes, #101) a session directly, technique-scoped or generic.
 * Ensures a main thread exists to spawn it from, then defers to
 * createSessionThread for the actual resume-or-create decision (which also
 * handles persisting `opener` as the first message, skipped for a resumed
 * session that already has messages).
 *
 * Every session in the app is created through here or through
 * `createSessionThread` directly, and both are only ever reached from
 * something the user tapped: the chat card's start buttons
 * (`POST /api/chat/sessions`), a technique page's CTA
 * (`startSessionForTechnique`), or a session invite's link. No model tool
 * opens a session — see `packages/ai/src/chat/tools.ts`.
 */
export async function launchSession(
  userId: string,
  { techniqueId, techniqueName, opener, contextBrief }: LaunchSessionInput,
): Promise<LaunchedSessionResult> {
  const parentThreadId = await ensureMainThreadId(userId);
  const session = await createSessionThread(userId, {
    parentThreadId,
    techniqueId,
    techniqueName,
    opener,
    contextBrief,
  });

  // Where in-app practice is recorded (the MCP connector records its own, at
  // its own surface — see `packages/mcp/src/techniques-get.ts` for why the two
  // differ). `TechniqueUsage` used to be written by
  // `getTechnique` — i.e. by something *reading* a technique record — so the
  // product's only outcome learner was correlating mood against lookups (see
  // that function's comment for the full list of what it broke).
  //
  // Only on a genuinely new session: a resumed one already recorded its
  // practice when it opened, and counting it again would make a person who
  // returns to finish something look like someone who practised twice.
  // Generic sessions record nothing — with no technique there is nothing to
  // attribute usage to.
  //
  // Best-effort: a missing analytics row must never cost someone the session
  // they just opened.
  if (techniqueId && !session.resumed) {
    try {
      await recordTechniquePractice(await resolveProfileId(userId), techniqueId);
    } catch (err) {
      console.error("[sessions] failed to record technique practice", err);
    }
  }

  return { id: session.id, slug: session.slug, resumed: session.resumed };
}

/** An unfinished session, as the return-landing greeting offers it (#101/#102). */
export type ResumableSession = {
  id: string;
  slug: string | null;
  title: string | null;
  techniqueName: string | null;
  techniqueSlug: string | null;
  updatedAt: Date;
};

/**
 * The user's most recently touched unfinished session, or null. Read-only
 * and index-backed (profile + kind + status), so the greeting can check for
 * one on every landing without costing a model call — the same rule the rest
 * of `getOpening` follows.
 */
export async function findResumableSession(userId: string): Promise<ResumableSession | null> {
  const profileId = await resolveProfileId(userId);
  const thread = await prisma.chatThread.findFirst({
    where: { profileId, kind: "session", status: "in_progress" },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      updatedAt: true,
      technique: { select: { name: true, slug: true } },
    },
  });
  if (!thread) return null;

  const { technique, ...rest } = thread;
  return {
    ...rest,
    techniqueName: technique?.name ?? null,
    techniqueSlug: technique?.slug ?? null,
  };
}

/** The current topic's boundary in a thread, for topic-shift detection
 * (packages/ai/src/chat/execute.ts): the latest message marked
 * `topicShift: true`, or null when the whole thread is still one topic.
 * Index-backed ([threadId, topicShift, createdAt]) rather than served by
 * the plain [threadId, createdAt] index — see the doc comment on that
 * index in schema.prisma. */
export async function getCurrentTopicBoundary(
  threadId: string,
): Promise<{ id: string; createdAt: Date } | null> {
  const row = await prisma.chatMessage.findFirst({
    where: { threadId, topicShift: true },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true },
  });
  return row ?? null;
}

/** How much of the current topic a context brief is built from. Generous
 * next to `TOPIC_SHIFT_CONTEXT_MESSAGES` (4, in @repo/ai's topic-shift
 * classifier) because this runs once per session rather than once per turn,
 * and the brief's whole job is to carry a topic over rather than to judge
 * its newest message. */
export const DEFAULT_TOPIC_WINDOW_MESSAGES = 30;

export type MainThreadTopicWindow = {
  threadId: string;
  /** Chronological, oldest first. */
  messages: { role: string; parts: unknown; createdAt: Date }[];
  /** `createdAt` of the newest message in the window — how old this topic is,
   * which is what decides how a brief built from it gets framed. */
  topicAt: Date;
};

/**
 * The caller's current main-thread topic: every message since the latest one
 * flagged `topicShift`, or the whole (capped) thread when nothing has been
 * flagged yet. The same notion of "the current topic window" that
 * `executeChatTurn` computes per turn for topic-shift detection and the
 * suggestion signal — read here for a session's context brief
 * (@repo/ai/chat's `buildSessionContextBrief`), which is the one consumer
 * that needs it from outside a chat turn.
 *
 * Returns null when there's no main thread yet, or when it has no messages —
 * a brand-new account clicking straight into a session has no topic to carry
 * over, and an empty brief is worse than none (it would tell the model there
 * is background it can't see).
 *
 * Two things about this window are worth knowing before building prose from
 * it. Its messages include assistant tool rows — a persisted quick-action
 * card, a session-start notice — which carry no text, so a transcript built
 * from them contributes nothing while still counting against `maxMessages`;
 * take the cap generously rather than tightly. And a quick action tapped on
 * `/` marks a boundary itself (`appendMainThreadAction`), so a window can
 * legitimately open on a card rather than on something the user said, leaving
 * almost no transcript to work from. That's a null brief downstream, which is
 * the correct degraded state.
 */
export async function getMainThreadTopicWindow(
  userId: string,
  { maxMessages = DEFAULT_TOPIC_WINDOW_MESSAGES }: { maxMessages?: number } = {},
): Promise<MainThreadTopicWindow | null> {
  const profileId = await resolveProfileId(userId);
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    select: { mainThreadId: true },
  });

  // Same resolution order as `getMainThread`: the linked pointer first, then
  // the newest `kind: "main"` thread for an account predating that link.
  const thread = profile?.mainThreadId
    ? await prisma.chatThread.findFirst({
        where: { id: profile.mainThreadId, profileId },
        select: { id: true },
      })
    : await prisma.chatThread.findFirst({
        where: { profileId, kind: "main" },
        orderBy: { updatedAt: "desc" },
        select: { id: true },
      });
  if (!thread) return null;

  const boundary = await getCurrentTopicBoundary(thread.id);

  // Read newest-first so `take` keeps the *recent* end of a long topic, then
  // flip back to chronological — same idiom as `executeChatTurn`'s history
  // read. A topic longer than the cap loses its oldest messages, not its
  // newest, which is the right half to drop for a "what's going on now" brief.
  const rows = await prisma.chatMessage.findMany({
    where: {
      threadId: thread.id,
      ...(boundary ? { createdAt: { gte: boundary.createdAt } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: maxMessages,
    select: { role: true, parts: true, createdAt: true },
  });
  if (rows.length === 0) return null;

  return {
    threadId: thread.id,
    messages: [...rows].reverse(),
    // rows[0] is the newest, since the read above is descending.
    topicAt: rows[0]!.createdAt,
  };
}

export type CompletedTechniqueSession = {
  outcomeSummary: string;
  /** The completion time, as close as this table gets to one: `status` flips
   * to completed and `outcomeSummary` is written in the same update, so
   * `updatedAt` is that moment for a finished session that nothing touches
   * afterwards. Only ever rendered at day granularity. */
  completedAt: Date;
};

/**
 * This person's own past run-throughs of one technique — the wrap-ups they
 * ended on, newest first. Feeds the "you've done this before" section of a
 * session's context brief, so a second cognitive-restructuring session can
 * open on "last time this was the deadline thing — same, or something new?"
 * instead of re-asking the setup from scratch.
 *
 * Only completed sessions with a real wrap-up: an in-progress session is
 * either the one being opened right now (`createSessionThread` resumes rather
 * than duplicating) or one abandoned mid-way with nothing concluded to carry.
 */
export async function listCompletedTechniqueSessions(
  userId: string,
  techniqueId: string,
  limit = 2,
): Promise<CompletedTechniqueSession[]> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.chatThread.findMany({
    where: {
      profileId,
      kind: "session",
      techniqueId,
      status: "completed",
      outcomeSummary: { not: null },
    },
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: { outcomeSummary: true, updatedAt: true },
  });
  return rows.map((row) => ({
    outcomeSummary: row.outcomeSummary!,
    completedAt: row.updatedAt,
  }));
}

export type AttachSessionContextBriefInput = {
  threadId: string;
  brief: string;
  origin: SessionContextOrigin;
  topicAt: Date;
};

/**
 * Stores a session's context brief, once. Ownership-scoped and
 * **set-if-null only**, same convention as `Profile.mainThreadId`: the brief
 * is a snapshot of what the main thread was about when the session opened,
 * so a resumed session must keep the one it opened with rather than being
 * re-narrated against a thread that has since moved on. That also makes a
 * double-fire (two `after()` callbacks racing, a retried request) idempotent
 * rather than a last-writer-wins overwrite.
 *
 * Returns whether this call was the one that wrote it. A `false` is a normal
 * outcome, not a failure — the brief was already there, or the thread isn't
 * this profile's.
 */
export async function attachSessionContextBrief(
  userId: string,
  { threadId, brief, origin, topicAt }: AttachSessionContextBriefInput,
): Promise<boolean> {
  const profileId = await resolveProfileId(userId);
  const { count } = await prisma.chatThread.updateMany({
    where: { id: threadId, profileId, kind: "session", contextBrief: null },
    data: { contextBrief: brief, contextBriefOrigin: origin, contextBriefTopicAt: topicAt },
  });
  return count > 0;
}

/** Ceiling on a client-supplied message id, so a hostile client can't push an
 * unbounded string into the primary key. Comfortably above a cuid/uuid. */
const MAX_CLIENT_MESSAGE_ID_LENGTH = 64;

export type AppendUserTurnInput = {
  threadId: string;
  /** The id the browser already holds for this message. Reusing it as the
   * row's primary key is what makes the write idempotent: a double-submit,
   * a two-tab race, or a retry of a request whose response was lost all
   * carry the same id and so collide on insert instead of appending a
   * second copy of the same turn. */
  id: string;
  parts: Prisma.InputJsonValue;
  topicShift: boolean;
};

/**
 * Persists a user turn *before* its model call runs, rather than alongside
 * the assistant reply once the turn finishes.
 *
 * Two things follow from writing it up front. A turn that dies mid-stream —
 * a provider error, or the route's `maxDuration` cut — no longer loses the
 * user's own message along with the reply that never arrived; the thread
 * reads back as a question still waiting for an answer, which is what
 * actually happened. And because the row is keyed on the id the client
 * generated, a duplicate submit is a unique-constraint collision rather
 * than a second turn: `created: false` tells the caller this exact message
 * is already in flight or already answered, and it should stop instead of
 * running a second model call over the same input.
 *
 * Ownership-scoped like the rest of the thread writes here: a thread that
 * isn't the caller's reads as missing rather than 403-ing.
 */
export async function appendUserTurn(
  userId: string,
  { threadId, id, parts, topicShift }: AppendUserTurnInput,
): Promise<{ created: boolean; id: string } | null> {
  if (!id || id.length > MAX_CLIENT_MESSAGE_ID_LENGTH) return null;

  const profileId = await resolveProfileId(userId);
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, profileId },
    select: { id: true },
  });
  if (!thread) return null;

  try {
    const row = await prisma.chatMessage.create({
      data: { id, threadId, role: "user", parts, topicShift },
      select: { id: true },
    });
    return { created: true, id: row.id };
  } catch (err) {
    // P2002 — this id is already a row on this thread, i.e. the same turn
    // arrived twice. Deliberately not an error: the caller's job is to stop,
    // not to recover.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { created: false, id };
    }
    throw err;
  }
}

/**
 * Marks the thread's newest user message as opening a new topic — the write
 * behind the "start a new topic?" card (`POST /api/chat/topic-shift`).
 *
 * A topic boundary is only ever created deliberately now: the classifier in
 * `packages/ai/src/chat/execute.ts` proposes, and this is what running it
 * through the card actually commits.
 *
 * Prefers an explicit `messageId` when the caller has one. It can now: since
 * `appendUserTurn` persists the user row under the id the browser generated,
 * the client's id *is* this row's id, so the card can name the exact message
 * it was asking about. That closes a race the newest-message fallback below
 * can't — a confirm landing while another turn is mid-flight would otherwise
 * mark whichever user row happened to be newest by then.
 *
 * The fallback stays for a client that doesn't send one: the newest user
 * message on the thread. The card is cleared the moment another message goes
 * out (see chat-client.tsx), so "newest" is normally the turn the user was
 * answering about.
 *
 * Ownership-scoped the same way the reads here are: a thread that isn't the
 * caller's simply has nothing to mark.
 */
export async function markTopicBoundary(
  userId: string,
  threadId: string,
  messageId?: string,
): Promise<{ id: string } | null> {
  const profileId = await resolveProfileId(userId);
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, profileId },
    select: { id: true },
  });
  if (!thread) return null;

  const newest = messageId
    ? await prisma.chatMessage.findFirst({
        // `threadId` is redundant against a primary-key lookup, but it keeps
        // the ownership check above load-bearing: an id from another user's
        // thread must not resolve here.
        where: { id: messageId, threadId, role: "user" },
        select: { id: true, topicShift: true },
      })
    : await prisma.chatMessage.findFirst({
        where: { threadId, role: "user" },
        orderBy: { createdAt: "desc" },
        select: { id: true, topicShift: true },
      });
  if (!newest || newest.topicShift) return newest ? { id: newest.id } : null;

  await prisma.chatMessage.update({
    where: { id: newest.id },
    data: { topicShift: true },
  });
  return { id: newest.id };
}

/** The profile's one persistent main thread (#114), plus what the return
 * landing needs to offer its scrollback: the newest persisted message's id,
 * which anchors the first history page (#102). Null `latestMessageId` means
 * the thread has nothing to show yet. */
export type MainThread = {
  id: string;
  slug: string | null;
  latestMessageId: string | null;
};

/**
 * The caller's main thread, or null when they've never sent a message (it's
 * created lazily by /api/chat's first turn, which is also what links
 * `Profile.mainThreadId`). Falls back to the newest `kind: "main"` thread
 * for an account that predates that link.
 */
export async function getMainThread(userId: string): Promise<MainThread | null> {
  const profileId = await resolveProfileId(userId);
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    select: { mainThreadId: true },
  });

  const thread = profile?.mainThreadId
    ? await prisma.chatThread.findFirst({
        where: { id: profile.mainThreadId, profileId },
        select: { id: true, slug: true },
      })
    : await prisma.chatThread.findFirst({
        where: { profileId, kind: "main" },
        orderBy: { updatedAt: "desc" },
        select: { id: true, slug: true },
      });
  if (!thread) return null;

  const latest = await prisma.chatMessage.findFirst({
    where: { threadId: thread.id },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return { ...thread, latestMessageId: latest?.id ?? null };
}

export type MainThreadConversationMessage = {
  id: string;
  role: string;
  parts: unknown;
  createdAt: Date;
};

export type MainThreadConversation = {
  threadId: string;
  messages: MainThreadConversationMessage[];
};

/**
 * Returns the full main thread conversation messages for the given user (oldest first).
 */
export async function getMainThreadConversation(
  userId: string,
): Promise<MainThreadConversation | null> {
  const mainThread = await getMainThread(userId);
  if (!mainThread) return null;

  const messages = await prisma.chatMessage.findMany({
    where: { threadId: mainThread.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, role: true, parts: true, createdAt: true },
  });

  return {
    threadId: mainThread.id,
    messages,
  };
}

/** How many messages one scrollback page loads. Small enough that the first
 * tap on "Show earlier messages" lands instantly, big enough that scrolling
 * a long thread isn't a request per screen. */
export const THREAD_HISTORY_PAGE_SIZE = 20;
export const MAX_THREAD_HISTORY_PAGE_SIZE = 50;

export type ThreadHistoryMessage = {
  id: string;
  role: string;
  parts: unknown;
  createdAt: Date;
  topicShift: boolean;
};

export type ThreadHistoryPage = {
  /** Oldest-first, ready to prepend above whatever is already on screen. */
  messages: ThreadHistoryMessage[];
  /** The id to pass as the next `before` cursor, or null at the top of the
   * thread. */
  nextCursor: string | null;
  hasMore: boolean;
};

export type ThreadHistoryPageInput = {
  threadId: string;
  /** Page backwards from this message id. */
  before?: string;
  /** Whether `before` itself belongs in the page. The return landing's first
   * page is inclusive — its cursor is the newest message at render time, and
   * that one hasn't been drawn yet — while every page after it is exclusive,
   * since its cursor is a message already on screen. */
  inclusive?: boolean;
  limit?: number;
};

/**
 * One page of a thread's scrollback, newest page first (#102). Keyset
 * pagination on the message id rather than `createdAt`, because a turn's
 * user and assistant rows are written in one transaction and can share a
 * timestamp — a time-based cursor would silently drop one of them.
 *
 * Scoped to the caller's own profile: an id that isn't theirs reads as an
 * empty thread rather than 403-ing, same shape of guard as the rest of the
 * thread reads.
 */
export async function listThreadMessagesPage(
  userId: string,
  { threadId, before, inclusive = false, limit = THREAD_HISTORY_PAGE_SIZE }: ThreadHistoryPageInput,
): Promise<ThreadHistoryPage> {
  const profileId = await resolveProfileId(userId);
  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, profileId },
    select: { id: true },
  });
  if (!thread) return { messages: [], nextCursor: null, hasMore: false };

  const take = Math.min(Math.max(limit, 1), MAX_THREAD_HISTORY_PAGE_SIZE);
  // One extra row is the "is there more above this" probe — cheaper and
  // more honest than a separate count that can race with a new turn.
  const rows = await prisma.chatMessage.findMany({
    where: { threadId },
    orderBy: { createdAt: "desc" },
    take: take + 1,
    ...(before ? { cursor: { id: before }, skip: inclusive ? 0 : 1 } : {}),
    select: { id: true, role: true, parts: true, createdAt: true, topicShift: true },
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    messages: page.slice().reverse(),
    nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    hasMore,
  };
}

export type CompleteSessionThreadInput = {
  threadId: string;
  /** The session's wrap-up in the model's words. Omitted (or blank) for a
   * manual "End session" with nothing recorded — the column stays null and
   * the wrap-up card falls back to its own copy. */
  outcomeSummary?: string;
};

export type CompletedSessionThread = {
  id: string;
  slug: string | null;
  title: string | null;
  techniqueName: string | null;
  outcomeSummary: string | null;
  /** True when this call is what flipped the status — false when the session
   * was already completed (a second End session tap, or the model calling
   * session_complete twice). Either way the row ends up completed. */
  justCompleted: boolean;
};

/**
 * Closes a session thread (#117): flips `status` to "completed" and records
 * the wrap-up on `outcomeSummary`. One path for both triggers — the model's
 * `session_complete` chat tool and the user's manual "End session" control —
 * since there's no third outcome to encode (no separate abandoned state, see
 * #114).
 *
 * Idempotent: completing an already-completed session doesn't overwrite the
 * outcome that was recorded the first time, so a stray second call can't
 * blank out a real wrap-up. Ownership and kind are re-checked here rather
 * than trusted from the caller, exactly like createSessionThread.
 */
export async function completeSessionThread(
  userId: string,
  { threadId, outcomeSummary }: CompleteSessionThreadInput,
): Promise<CompletedSessionThread> {
  const profileId = await resolveProfileId(userId);

  const thread = await prisma.chatThread.findUnique({
    where: { id: threadId },
    select: {
      profileId: true,
      kind: true,
      status: true,
      outcomeSummary: true,
      technique: { select: { name: true } },
    },
  });
  if (!thread || thread.profileId !== profileId) {
    throw new Error("completeSessionThread: session not found for this profile");
  }
  if (thread.kind !== "session") {
    throw new Error("completeSessionThread: only a session thread can be completed");
  }

  const alreadyCompleted = thread.status === "completed";
  const trimmed = outcomeSummary?.trim();
  const nextOutcome = alreadyCompleted
    ? (thread.outcomeSummary ?? (trimmed || null))
    : (trimmed || null);

  const updated = await prisma.chatThread.update({
    where: { id: threadId },
    data: { status: "completed", outcomeSummary: nextOutcome },
    select: { id: true, slug: true, title: true, outcomeSummary: true },
  });

  return {
    ...updated,
    techniqueName: thread.technique?.name ?? null,
    justCompleted: !alreadyCompleted,
  };
}

export type SessionCompletionNoticeInput = {
  sessionThreadId: string;
  techniqueName: string | null;
  outcomeSummary: string | null;
  /** Pre-built link back to the session. Constructed by the caller (packages/ai's
   * session_complete tool, which already builds this same URL for its own
   * return value) rather than here — this package's CLAUDE.md keeps
   * presentation/URLs out of the query layer. */
  url: string;
};

/**
 * Leaves a durable pointer in the caller's main thread when a technique
 * session finishes (#124). Without this, the only trace of a completed
 * session back in the main thread was a same-tab toast — gone on reload, and
 * with no way to find the session again by scrolling back through history.
 * Call only once per completion (guard on `CompletedSessionThread.justCompleted`
 * from `completeSessionThread`) — a no-op when the caller has no main thread
 * yet.
 */
export async function appendSessionCompletionNotice(
  userId: string,
  { sessionThreadId, techniqueName, outcomeSummary, url }: SessionCompletionNoticeInput,
): Promise<void> {
  const mainThread = await getMainThread(userId);
  if (!mainThread || mainThread.id === sessionThreadId) return;

  await prisma.chatMessage.create({
    data: {
      threadId: mainThread.id,
      role: "assistant",
      parts: [
        {
          type: "tool-session_reference",
          toolCallId: `session-ref-${sessionThreadId}`,
          state: "output-available",
          input: {},
          output: { techniqueName, outcomeSummary, url },
        },
      ] as unknown as Prisma.InputJsonValue,
    },
  });
}

/** The stable tool-call id a session's main-thread start record carries.
 * Derived from the session's own thread id rather than random, so the client
 * can append the same part optimistically and a reload lands on one row, not
 * two (see `chat-client.tsx`'s `startSession`). */
export function sessionStartPartId(sessionThreadId: string): string {
  return `session-start-${sessionThreadId}`;
}

export type SessionStartNoticeInput = {
  sessionThreadId: string;
  slug: string | null;
  techniqueName: string;
  /** The catalogue technique's slug, or null for a generic session. Stored
   * so reopening this session from the row months later can look its facets
   * back up (`getSessionTechniqueSummary`) and draw the same header the live
   * start drew. Rows written before this existed have no slug and fall back
   * to the name alone, exactly as they did then. */
  techniqueSlug: string | null;
  resumed: boolean;
  opener: string | null;
  /** Pre-built link into the session, same convention (and same reason) as
   * `SessionCompletionNoticeInput.url`: the caller owns URLs, not this
   * layer. */
  url: string;
};

/**
 * Records in the main thread that a session was started — the counterpart to
 * `appendSessionCompletionNotice`, and the reason the transcript can still
 * answer "what did I actually do here" after a reload.
 *
 * This used to happen for free: starting a session *was* a model tool call,
 * so the call itself persisted with the assistant's turn. Sessions are now
 * only ever started by the user tapping a card (`POST /api/chat/sessions`),
 * which is not a model turn and persists nothing on its own — so without
 * this write, a session start would leave no trace in the main thread at all.
 *
 * The part deliberately keeps the old `tool-sessions_start` type even though
 * no tool by that name exists any more: it's what `sessionStartFrom` and
 * `SessionStartRow` (apps/web's message-row.tsx) already read, so every
 * session-start row ever written — before and after the tool was removed —
 * renders through the same path. The AI SDK skips validating a `tool-*` part
 * whose tool is absent as long as it carries a terminal state, which is why
 * `state` here must stay `"output-available"`.
 *
 * Idempotent per session thread: a second start for the same session (a
 * resume, or a double tap) updates that row's own record rather than
 * stacking another one.
 */
export async function appendSessionStartNotice(
  userId: string,
  { sessionThreadId, slug, techniqueName, techniqueSlug, resumed, opener, url }: SessionStartNoticeInput,
): Promise<void> {
  const mainThread = await getMainThread(userId);
  if (!mainThread || mainThread.id === sessionThreadId) return;

  const toolCallId = sessionStartPartId(sessionThreadId);
  const parts = [
    {
      type: "tool-sessions_start",
      toolCallId,
      state: "output-available",
      input: {},
      output: {
        threadId: sessionThreadId,
        slug,
        techniqueName,
        techniqueSlug,
        url,
        resumed,
        opener,
      },
    },
  ] as unknown as Prisma.InputJsonValue;

  const existing = await prisma.chatMessage.findFirst({
    where: {
      threadId: mainThread.id,
      role: "assistant",
      parts: { array_contains: [{ toolCallId }] },
    },
    select: { id: true },
  });
  if (existing) {
    await prisma.chatMessage.update({ where: { id: existing.id }, data: { parts } });
    return;
  }

  await prisma.chatMessage.create({
    data: { threadId: mainThread.id, role: "assistant", parts },
  });
}

export type MainThreadActionInput = {
  /** The id the browser already rendered this row under, so the optimistic
   * card and the persisted row are one message rather than two after a
   * reload. Mirrors `appendUserTurn`, which persists a user turn under the
   * id the client generated for the same reason. A collision (a replayed
   * id) updates that row instead of stacking a duplicate. */
  id: string;
  /** The `tool-*` part type the card dispatches on (`cardIdForPart`,
   * @repo/ui) — validated against an allowlist by the caller, never free
   * text off the wire. */
  toolType: string;
  /** The tool's own output, resolved server-side. Never accepted from the
   * client: it's what the card renders and what later turns read back. */
  output: unknown;
  /** True when this action is the first thing in a new topic — a quick
   * action tapped on `/`, which is a deliberate fresh start (see
   * `getCurrentTopicBoundary` and apps/web's homepage composer). */
  topicShift?: boolean;
};

/**
 * Records a main-thread action that skipped the model entirely — the
 * "Check in" / "Gain insights" / "Goals" cards on `/` and in the composer
 * row, which fetch their own data and render it as a tool card without a
 * chat turn (`chat-client.tsx`'s `runDirectAction`).
 *
 * Those cards used to be client-only: appended to React state, never
 * written, and gone on the next reload. So the main thread's own transcript
 * couldn't answer what someone had actually done in it — and, because a
 * boundary has to be marked on a real row, a quick action tapped from `/`
 * had nothing to carry the new topic either. Both problems are the same
 * missing row.
 *
 * Written as an `assistant` message, matching how the same part arrives when
 * a model turn produces it: the card is the app answering, and a fake user
 * turn ("Show my goals") would put words in the user's mouth that they never
 * typed.
 *
 * Creates the main thread if the profile hasn't got one yet — a quick action
 * can legitimately be the first thing a new account ever does, the same case
 * `ensureMainThreadId` already covers for session invites.
 */
export async function appendMainThreadAction(
  userId: string,
  { id, toolType, output, topicShift = false }: MainThreadActionInput,
): Promise<{ id: string; threadId: string }> {
  const threadId = await ensureMainThreadId(userId);
  const parts = [
    {
      type: toolType,
      toolCallId: id,
      state: "output-available",
      input: {},
      output,
    },
  ] as unknown as Prisma.InputJsonValue;

  // Scoped by `threadId` as well as `id`, not a plain upsert on the id: the
  // id comes off the wire, and an upsert would let a caller overwrite any
  // message row in the database by guessing one — including another
  // profile's. Updating nothing is the safe outcome for an id that isn't
  // ours; the create below then either takes it (new id) or loses the race
  // to whoever owns it (unique violation) and writes under a fresh one.
  const updated = await prisma.chatMessage.updateMany({
    where: { id, threadId },
    data: { parts, topicShift },
  });
  if (updated.count > 0) return { id, threadId };

  try {
    const created = await prisma.chatMessage.create({
      data: { id, threadId, role: "assistant", parts, topicShift },
      select: { id: true },
    });
    return { id: created.id, threadId };
  } catch {
    const created = await prisma.chatMessage.create({
      data: { threadId, role: "assistant", parts, topicShift },
      select: { id: true },
    });
    return { id: created.id, threadId };
  }
}

const UNTITLED_CHAT_TITLE = "Untitled conversation";

/**
 * A single entry in the source-agnostic session list. `source` says where
 * it came from; `id` addresses the underlying record (a ConversationSummary
 * for "claude", a ChatThread for "app"), which the caller uses to build the
 * right detail link. `date` is the timestamp to sort and display by
 * (a summary's createdAt, a thread's last-active updatedAt).
 */
export type UnifiedSessionListItem = {
  id: string;
  /** URL-friendly identifier for /sessions/{slug}. Null only for a
   * pre-backfill legacy row — callers fall back to `id` in that case. */
  slug: string | null;
  source: SessionSource;
  title: string;
  date: Date;
  /** Resumable vs. wrapped-up. A "claude" summary is always a finished,
   * read-only record, so it reports "completed"; an "app" entry mirrors its
   * ChatThread's own status. */
  status: "in_progress" | "completed";
  /** The session's own wrap-up line — ChatThread.outcomeSummary for an
   * "app" entry, the ConversationSummary text for a "claude" one. Null for
   * an in-progress "app" session, which has no outcome yet. */
  outcomeSummary: string | null;
  /** Technique name, when the entry is a technique-driven session — null
   * for a "claude" summary (no technique relation) and for a legacy "app"
   * thread saved without one. */
  technique: string | null;
};

/** Upper bound for the human-facing session history page (which asks for
 * its whole list, unlike the assistant's paged MAX_SESSIONS_LIST_LIMIT). */
export const MAX_UNIFIED_SESSIONS = 200;

/**
 * The user's sessions across every surface, most recent first: Claude
 * conversations (saved ConversationSummary rows) merged with in-app
 * technique sessions (`kind: "session"` ChatThread rows — **not** the one
 * persistent `kind: "main"` thread, which is the ongoing chat itself and
 * has no place in a session history).
 *
 * Fetches up to `limit` from each side, then merges and trims — so the
 * combined result is the true `limit` most-recent across both.
 */
export async function listUnifiedSessions(
  userId: string,
  limit: number = DEFAULT_SESSIONS_LIST_LIMIT,
): Promise<UnifiedSessionListItem[]> {
  const profileId = await resolveProfileId(userId);
  const take = Math.min(limit, MAX_UNIFIED_SESSIONS);

  const [summaries, threads] = await Promise.all([
    prisma.conversationSummary.findMany({
      where: { profileId, source: "claude" },
      orderBy: { createdAt: "desc" },
      take,
      select: { id: true, title: true, slug: true, createdAt: true, summary: true },
    }),
    prisma.chatThread.findMany({
      where: { profileId, kind: "session" },
      orderBy: { updatedAt: "desc" },
      take,
      select: {
        id: true,
        title: true,
        slug: true,
        updatedAt: true,
        status: true,
        outcomeSummary: true,
        technique: { select: { name: true } },
      },
    }),
  ]);

  const merged: UnifiedSessionListItem[] = [
    ...summaries.map((s) => ({
      id: s.id,
      slug: s.slug,
      source: "claude" as const,
      title: s.title,
      date: s.createdAt,
      status: "completed" as const,
      outcomeSummary: s.summary,
      technique: null,
    })),
    ...threads.map((t) => ({
      id: t.id,
      slug: t.slug,
      source: "app" as const,
      title: t.title ?? UNTITLED_CHAT_TITLE,
      date: t.updatedAt,
      status: t.status === "completed" ? ("completed" as const) : ("in_progress" as const),
      outcomeSummary: t.outcomeSummary,
      technique: t.technique?.name ?? null,
    })),
  ];

  merged.sort((a, b) => b.date.getTime() - a.date.getTime());
  return merged.slice(0, take);
}

/**
 * Total number of sessions across both surfaces — Claude conversation
 * summaries plus in-app technique sessions. Mirrors listUnifiedSessions'
 * `kind: "session"` scoping (the persistent main thread isn't a session).
 */
export async function countUnifiedSessions(userId: string): Promise<number> {
  const profileId = await resolveProfileId(userId);
  const [summaryCount, threadCount] = await Promise.all([
    prisma.conversationSummary.count({ where: { profileId, source: "claude" } }),
    prisma.chatThread.count({ where: { profileId, kind: "session" } }),
  ]);
  return summaryCount + threadCount;
}

export type UnifiedSessionDetail = {
  id: string;
  slug: string | null;
  source: SessionSource;
  title: string;
  date: Date;
  status: "in_progress" | "completed";
  outcomeSummary: string | null;
  technique: string | null;
};

export type GetUnifiedSessionResult =
  | { status: "not_found" }
  | { status: "ok"; session: UnifiedSessionDetail };

/**
 * Full detail for one session across either surface, scoped to the
 * requesting user so an id can't be used to read another user's session —
 * mirrors the lookup apps/web/app/sessions/[slug]/page.tsx does inline
 * (technique-driven ChatThread first, ConversationSummary fallback).
 */
export async function getUnifiedSession(
  userId: string,
  id: string,
): Promise<GetUnifiedSessionResult> {
  const profileId = await resolveProfileId(userId);

  const thread = await prisma.chatThread.findFirst({
    where: { id, profileId, kind: "session" },
    select: {
      id: true,
      title: true,
      slug: true,
      updatedAt: true,
      status: true,
      outcomeSummary: true,
      technique: { select: { name: true } },
    },
  });
  if (thread) {
    return {
      status: "ok",
      session: {
        id: thread.id,
        slug: thread.slug,
        source: "app",
        title: thread.title ?? UNTITLED_CHAT_TITLE,
        date: thread.updatedAt,
        status: thread.status === "completed" ? "completed" : "in_progress",
        outcomeSummary: thread.outcomeSummary,
        technique: thread.technique?.name ?? null,
      },
    };
  }

  const summary = await prisma.conversationSummary.findFirst({
    where: { id, profileId, source: "claude" },
    select: { id: true, title: true, slug: true, createdAt: true, summary: true },
  });
  if (!summary) return { status: "not_found" };

  return {
    status: "ok",
    session: {
      id: summary.id,
      slug: summary.slug,
      source: "claude",
      title: summary.title,
      date: summary.createdAt,
      status: "completed",
      outcomeSummary: summary.summary,
      technique: null,
    },
  };
}

/** How many messages have to sit past the current compaction watermark
 * before it's worth spending a model call to fold them in. Below this the
 * live window still covers them, so there is nothing a recap would add. */
export const COMPACTION_TRIGGER_MESSAGES = 40;

/** How much of the uncompacted tail one pass folds in. A cap on the prompt,
 * not on eventual coverage — the watermark advances by this much per run and
 * the next run picks up where it left off. */
export const COMPACTION_BATCH_MESSAGES = 120;

/** A thread with enough new history to be worth recapping, plus the material
 * to do it with. */
export type ThreadNeedingCompaction = {
  id: string;
  profileId: string;
  /** The recap this run is extending, or null on a thread's first pass. Fed
   * back into the prompt so the result is one continuous recap rather than a
   * pile of disjoint ones. */
  previousSummary: string | null;
  /** Uncompacted messages, oldest first, capped at `COMPACTION_BATCH_MESSAGES`. */
  messages: { id: string; role: string; parts: unknown }[];
};

/**
 * Threads whose history has outgrown the window a chat turn actually sends,
 * and so needs folding into their rolling recap.
 *
 * "Outgrown" is measured from the compaction watermark
 * (`ThreadCompaction.throughMessageId`), not from the start of the thread:
 * once a thread is compacted, only what has happened since counts. The
 * `settledBefore` filter keeps a live conversation out of the batch, the same
 * way `listThreadsNeedingSummary` does — a thread mid-turn would only need
 * redoing on its next message.
 *
 * Ordered oldest-touched first so the backlog drains fairly rather than
 * starving a quiet thread behind a busy one.
 */
export async function listThreadsNeedingCompaction(
  limit: number,
  settledBefore: Date,
): Promise<ThreadNeedingCompaction[]> {
  const candidates = await prisma.chatThread.findMany({
    where: { updatedAt: { lt: settledBefore }, messages: { some: {} } },
    orderBy: { updatedAt: "asc" },
    // Over-fetch: the count that actually decides eligibility is per-thread
    // and relative to each one's own watermark, so it can't be expressed in
    // this `where`. Threads that turn out to have too little new material are
    // dropped below rather than filling the batch.
    take: limit * 5,
    select: {
      id: true,
      profileId: true,
      compaction: { select: { summary: true, throughMessageId: true } },
    },
  });

  const due: ThreadNeedingCompaction[] = [];
  for (const thread of candidates) {
    if (due.length >= limit) break;

    // Everything after the watermark, oldest first. A watermark pointing at a
    // deleted row would silently match nothing, so resolve it to a timestamp
    // and fall back to the whole thread if it has gone.
    const boundary = thread.compaction
      ? await prisma.chatMessage.findUnique({
          where: { id: thread.compaction.throughMessageId },
          select: { createdAt: true },
        })
      : null;

    const pending = await prisma.chatMessage.findMany({
      where: {
        threadId: thread.id,
        ...(boundary ? { createdAt: { gt: boundary.createdAt } } : {}),
      },
      orderBy: { createdAt: "asc" },
      take: COMPACTION_BATCH_MESSAGES,
      select: { id: true, role: true, parts: true },
    });

    if (pending.length < COMPACTION_TRIGGER_MESSAGES) continue;

    due.push({
      id: thread.id,
      profileId: thread.profileId,
      previousSummary: thread.compaction?.summary ?? null,
      messages: pending,
    });
  }

  return due;
}

/**
 * Writes (or advances) a thread's rolling recap.
 *
 * Upsert rather than create: there is one row per thread and it moves forward,
 * so a second pass extends the recap and re-points the watermark instead of
 * leaving a trail of partial ones. `messageCount` accumulates across passes,
 * so it reads as "how much history this recap stands in for".
 */
export async function saveThreadCompaction(input: {
  threadId: string;
  summary: string;
  throughMessageId: string;
  messageCount: number;
}): Promise<void> {
  await prisma.threadCompaction.upsert({
    where: { threadId: input.threadId },
    create: {
      threadId: input.threadId,
      summary: input.summary,
      throughMessageId: input.throughMessageId,
      messageCount: input.messageCount,
    },
    update: {
      summary: input.summary,
      throughMessageId: input.throughMessageId,
      messageCount: { increment: input.messageCount },
    },
  });
}

/**
 * A thread's rolling recap, for the prompt. Ownership-scoped: a thread that
 * isn't the caller's reads as having none.
 */
export async function getThreadCompaction(
  userId: string,
  threadId: string,
): Promise<{ summary: string; messageCount: number } | null> {
  const profileId = await resolveProfileId(userId);
  const row = await prisma.threadCompaction.findFirst({
    where: { threadId, thread: { profileId } },
    select: { summary: true, messageCount: true },
  });
  return row ?? null;
}

/** How much of a thread the summarizer reads — its newest page, not all of
 * it. A recap is a few hundred words either way; feeding it ten thousand
 * messages only makes it cost more to produce. */
export const SUMMARY_TRANSCRIPT_MESSAGES = 200;

/** One in-app chat thread awaiting a summary, with its transcript. */
export type ThreadNeedingSummary = {
  id: string;
  profileId: string;
  messages: { role: string; parts: unknown }[];
};

/**
 * In-app chat threads that should be summarized but aren't yet: no linked
 * ConversationSummary, at least one message, and untouched since
 * `settledBefore` (so an in-progress conversation isn't summarized
 * mid-stream). Ordered oldest-first so the drain clears the backlog fairly.
 * Empty/abandoned threads are excluded by the `messages: { some }` filter,
 * so they don't get re-scanned every run.
 *
 * Each thread's transcript is capped at `SUMMARY_TRANSCRIPT_MESSAGES` (its
 * newest page, returned chronologically). This read was unbounded, which on a
 * long-lived main thread meant pulling every message row — times `limit`
 * threads in one pass — into memory to produce a few hundred words. A recap
 * doesn't get better for having the whole thread; it gets more expensive.
 */
export async function listThreadsNeedingSummary(
  limit: number,
  settledBefore: Date,
): Promise<ThreadNeedingSummary[]> {
  const rows = await prisma.chatThread.findMany({
    where: {
      kind: "main",
      summary: null,
      updatedAt: { lt: settledBefore },
      messages: { some: {} },
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
    select: {
      id: true,
      profileId: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: SUMMARY_TRANSCRIPT_MESSAGES,
        select: { role: true, parts: true },
      },
    },
  });
  // `desc` above is what makes `take` keep the *newest* page; the summarizer
  // wants it chronological.
  return rows.map((row) => ({ ...row, messages: [...row.messages].reverse() }));
}

export const DEFAULT_ANALYSIS_WINDOW_DAYS = 90;

export type SchoolBreakdown = {
  school: string;
  techniqueCount: number;
  share: number;
};

export type MoodStats = {
  checkinCount: number;
  averageRating: number | null;
  priorAverageRating: number | null;
  delta: number | null;
  trend: MoodTrend;
};

export type SessionsAnalysis = {
  windowDays: number;
  /** Sessions in the window across both surfaces: Claude conversation
   * summaries plus in-app chat threads (source-agnostic). */
  totalSessions: number;
  totalTechniqueUsages: number;
  schoolBreakdown: SchoolBreakdown[];
  mostUsedSchool: string | null;
  trend: "up" | "down" | "steady" | "new";
  mood: MoodStats;
};

/**
 * Pattern-level view across a user's history, grounded in TechniqueUsage
 * (which technique -> school was invoked, and when) rather than the
 * freeform summary text saved by save_conversation_summary — conversation
 * summaries have no structural link to a school, so classifying them
 * would mean guessing from prose. Technique usage does, and is exactly
 * what the dashboard's "favorite school" stat already uses.
 */
export async function analyzeSessions(
  userId: string,
  windowDays: number = DEFAULT_ANALYSIS_WINDOW_DAYS,
): Promise<SessionsAnalysis> {
  const profileId = await resolveProfileId(userId);
  const now = Date.now();
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const since = new Date(now - windowMs);
  const priorSince = new Date(now - 2 * windowMs);

  const [
    usages,
    priorUsageCount,
    claudeSummaryCount,
    chatThreadCount,
    moodCheckins,
    priorMoodCheckins,
  ] = await Promise.all([
    prisma.techniqueUsage.findMany({
      where: { profileId, createdAt: { gte: since } },
      include: { technique: { include: { school: true } } },
    }),
    prisma.techniqueUsage.count({
      where: { profileId, createdAt: { gte: priorSince, lt: since } },
    }),
    prisma.conversationSummary.count({
      where: { profileId, source: "claude", createdAt: { gte: since } },
    }),
    prisma.chatThread.count({
      where: { profileId, kind: "session", updatedAt: { gte: since } },
    }),
    prisma.moodCheckin.findMany({
      where: { profileId, createdAt: { gte: since } },
      select: { rating: true },
    }),
    prisma.moodCheckin.findMany({
      where: { profileId, createdAt: { gte: priorSince, lt: since } },
      select: { rating: true },
    }),
  ]);

  const countsBySchool = new Map<string, number>();
  for (const usage of usages) {
    const name = usage.technique.school.name;
    countsBySchool.set(name, (countsBySchool.get(name) ?? 0) + 1);
  }

  const schoolBreakdown: SchoolBreakdown[] = [...countsBySchool.entries()]
    .map(([school, techniqueCount]) => ({
      school,
      techniqueCount,
      share: techniqueCount / usages.length,
    }))
    .sort((a, b) => b.techniqueCount - a.techniqueCount);

  let trend: SessionsAnalysis["trend"] = "new";
  if (priorUsageCount > 0 || usages.length > 0) {
    if (priorUsageCount === 0) trend = "up";
    else if (usages.length > priorUsageCount) trend = "up";
    else if (usages.length < priorUsageCount) trend = "down";
    else trend = "steady";
  }

  const currentMoodAvg = averageMoodRating(moodCheckins);
  const priorMoodAvg = averageMoodRating(priorMoodCheckins);
  const { delta: moodDelta, trend: moodTrend } = deriveMoodTrend(currentMoodAvg, priorMoodAvg);

  return {
    windowDays,
    totalSessions: claudeSummaryCount + chatThreadCount,
    totalTechniqueUsages: usages.length,
    schoolBreakdown,
    mostUsedSchool: schoolBreakdown[0]?.school ?? null,
    trend,
    mood: {
      checkinCount: moodCheckins.length,
      averageRating: currentMoodAvg,
      priorAverageRating: priorMoodAvg,
      delta: moodDelta,
      trend: moodTrend,
    },
  };
}
