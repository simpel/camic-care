import { Prisma, prisma } from "../index";
import { buildSessionSlug, truncateThreadTitle } from "../slug";
import { averageMoodRating, deriveMoodTrend, type MoodTrend } from "./checkins";
import { resolveProfileId } from "./profile";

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

export type CreateSessionThreadInput = {
  parentThreadId: string;
  techniqueId: string;
  techniqueName: string;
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
  { parentThreadId, techniqueId, techniqueName }: CreateSessionThreadInput,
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

  // Scoped to the profile rather than to `parentThreadId`: the session is the
  // user's, and one main thread per profile makes the parent the same row in
  // practice anyway — matching on the profile just means a session opened
  // before a (legacy) second main thread existed is still found.
  const open = await prisma.chatThread.findFirst({
    where: { profileId, kind: "session", techniqueId, status: "in_progress" },
    orderBy: { updatedAt: "desc" },
    select: { id: true, parentId: true, techniqueId: true, status: true, title: true, slug: true },
  });
  if (open) return { ...open, resumed: true };

  const title = truncateThreadTitle(`${techniqueName} session`);
  const created = await prisma.chatThread.create({
    data: {
      profileId,
      kind: "session",
      parentId: parentThreadId,
      techniqueId,
      status: "in_progress",
      title,
    },
  });
  const withSlug = await prisma.chatThread.update({
    where: { id: created.id },
    data: { slug: buildSessionSlug(title, created.id) },
    select: { id: true, parentId: true, techniqueId: true, status: true, title: true, slug: true },
  });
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

/**
 * Starts (or resumes, #101) a technique session directly from a deliberate
 * click — the page-agnostic "open this technique's session sheet" entry
 * point (any page can offer one, not just the main thread's own quick-start
 * row). Same shape as a mid-conversation `sessions_start` tool call: ensures
 * a main thread exists to spawn off of (a technique page can be the very
 * first thing a brand-new account ever does), then defers to
 * createSessionThread for the actual resume-or-create decision. No opener
 * message is persisted here — the session sheet prefills its own starter
 * text client-side, same as a model-started session, rather than writing a
 * ChatMessage before the user has said anything.
 */
export async function startTechniqueSession(
  userId: string,
  { techniqueId, techniqueName }: { techniqueId: string; techniqueName: string },
): Promise<CreatedSessionThread> {
  const parentThreadId = await ensureMainThreadId(userId);
  return createSessionThread(userId, { parentThreadId, techniqueId, techniqueName });
}

export type CreateInviteSessionInput = {
  techniqueId: string;
  techniqueName: string;
  opener: string;
};

export type InviteSessionResult = {
  id: string;
  slug: string | null;
  /** True when an already-open session for this technique was handed back
   * instead of a new one (#101, via createSessionThread). */
  resumed: boolean;
};

/**
 * Starts (or resumes, #101) the technique session a clicked session invite
 * points at (#108): ensures a main thread exists to spawn it from, then
 * defers to createSessionThread for the actual resume-or-create decision
 * — this is not a parallel creation path, just the one extra step (main
 * thread may not exist yet) an invite click needs that a mid-conversation
 * sessions_start call never does.
 *
 * A brand-new session gets the invite's stored opener persisted as its
 * first message — a real ChatMessage, not an ephemeral greeting like the
 * main thread's — since /sessions/[slug] renders a thread's saved
 * messages directly with no ephemeral-greeting concept of its own. A
 * resumed session already has messages, so the opener is skipped rather
 * than appended a second time.
 */
export async function createInviteSession(
  userId: string,
  { techniqueId, techniqueName, opener }: CreateInviteSessionInput,
): Promise<InviteSessionResult> {
  const parentThreadId = await ensureMainThreadId(userId);
  const session = await createSessionThread(userId, { parentThreadId, techniqueId, techniqueName });

  if (!session.resumed) {
    await prisma.chatMessage.create({
      data: {
        threadId: session.id,
        role: "assistant",
        parts: [{ type: "text", text: opener }] as unknown as Prisma.InputJsonValue,
      },
    });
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

/** How many messages one scrollback page loads. Small enough that the first
 * tap on "Show earlier messages" lands instantly, big enough that scrolling
 * a long thread isn't a request per screen. */
export const THREAD_HISTORY_PAGE_SIZE = 20;
export const MAX_THREAD_HISTORY_PAGE_SIZE = 50;

export type ThreadHistoryMessage = {
  id: string;
  role: string;
  parts: unknown;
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
    select: { id: true, role: true, parts: true },
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    messages: page.slice().reverse(),
    nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    hasMore,
  };
}

export type CurrentVisitMessage = {
	id: string;
	role: string;
	parts: unknown;
	createdAt: Date;
};

export type CurrentVisitMessages = {
	/** Chronological, oldest-first — ready to hand straight to a chat client
	 * as `initialMessages`. */
	messages: CurrentVisitMessage[];
	/** True when the scan hit `VISIT_SCAN_CAP` before finding a real gap —
	 * this "visit" may actually run longer than what's returned. Not
	 * surfaced as an error, just a known edge case of the cap. */
	truncated: boolean;
};

// Mirrors apps/web/lib/visit-session.ts's IDLE_LIMIT_MS. packages/db can't
// import from apps/web, so the default is redeclared here rather than
// shared — keep the two in sync by hand if the idle window ever changes.
const DEFAULT_IDLE_LIMIT_MS = 30 * 60 * 1000;

// How far back to scan for the start of the current visit before giving up
// and treating the whole scanned window as "this visit" (see `truncated`).
const VISIT_SCAN_CAP = 250;

/**
 * The messages that belong to the thread's *current* visit (#118 follow-up):
 * walking backwards from the newest message, everything since the last gap
 * of `idleLimitMs` or more between consecutive messages. There's no stored
 * visit/session marker — this is computed purely from `createdAt` gaps,
 * using the same 30-minute idle rule the client-side visit cookie already
 * applies (`apps/web/lib/visit-session.ts`).
 *
 * Scoped to the caller's own profile, same guard as `listThreadMessagesPage`.
 */
export async function getCurrentVisitMessages(
	userId: string,
	threadId: string,
	idleLimitMs: number = DEFAULT_IDLE_LIMIT_MS,
): Promise<CurrentVisitMessages> {
	const profileId = await resolveProfileId(userId);
	const thread = await prisma.chatThread.findFirst({
		where: { id: threadId, profileId },
		select: { id: true },
	});
	if (!thread) return { messages: [], truncated: false };

	const rows = await prisma.chatMessage.findMany({
		where: { threadId },
		orderBy: { createdAt: "desc" },
		take: VISIT_SCAN_CAP,
		select: { id: true, role: true, parts: true, createdAt: true },
	});

	let cutoff = rows.length;
	for (let i = 0; i < rows.length - 1; i++) {
		const gap = rows[i]!.createdAt.getTime() - rows[i + 1]!.createdAt.getTime();
		if (gap >= idleLimitMs) {
			cutoff = i + 1;
			break;
		}
	}

	return {
		messages: rows.slice(0, cutoff).reverse(),
		truncated: cutoff === rows.length && rows.length === VISIT_SCAN_CAP,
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
        orderBy: { createdAt: "asc" },
        select: { role: true, parts: true },
      },
    },
  });
  return rows;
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
      where: { profileId, kind: "main", updatedAt: { gte: since } },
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
