import { NextResponse } from "next/server";
import {
  GENERIC_SESSION_FALLBACK_TITLE,
  MAX_GENERIC_SESSION_TITLE_LENGTH,
  MAX_SESSION_CONTEXT_LENGTH,
  appendSessionStartNotice,
  genericSessionOpener,
  getSessionTechniqueSummaryById,
  launchSession,
  resolveTechniqueRef,
  resolveTechniqueOffer,
  sessionStartPartId,
  techniqueSessionOpener,
} from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";
import { scheduleSessionContextBrief } from "@/src/features/chat/session-context-brief";

/**
 * Opens a practice session — the only path in the chat surface that creates
 * one, and it is only ever reached by the user tapping a button on a
 * `techniques_search` / `techniques_get` card (`TechniqueCard`, rendered by
 * `chat-client.tsx`).
 *
 * This replaces the `sessions_start` chat tool, which created the thread
 * inside its own `execute`. That made "a session exists" a consequence of the
 * model deciding one should, and the model would sometimes decide it in the
 * same turn it asked whether to — the user got a session they never agreed
 * to, and then a question about whether to start it. Moving the write behind
 * a tap is the fix: the model can offer (a card), and only a person can
 * accept (this route). Same division of labour as `/api/chat/topic-shift`,
 * where the classifier proposes a boundary and only a tap commits it.
 *
 * Two shapes, and the body picks one by which fields it carries:
 * - `techniqueSlug` — a catalogue technique the search matched.
 * - `title` — a generic session, for when nothing matched. The model wrote
 *   the title as `techniques_search`'s `sessionTitle`; it arrives back here
 *   from the card rather than being re-derived, so what the user tapped is
 *   what they get.
 *
 * `context` is the sentence or two of main-thread context the model put on
 * the card. A session thread carries none of the parent conversation, so this
 * is the only thing that crosses over — it becomes part of the opener, which
 * is persisted as the session's first message.
 *
 * Both `title` and `context` are model-authored strings that took a round
 * trip through the browser, so they're re-validated here rather than trusted:
 * a client can post anything, and these end up in a persisted message.
 * Ownership is enforced inside `launchSession`/`createSessionThread`, which
 * resolve the caller's own profile and refuse to spawn a session off anything
 * but their own main thread.
 */
export async function POST(req: Request) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    techniqueSlug?: unknown;
    title?: unknown;
    context?: unknown;
    offerId?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const techniqueSlug = typeof body.techniqueSlug === "string" ? body.techniqueSlug.trim() : "";
  const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
  const rawContext = typeof body.context === "string" ? body.context.trim() : "";
  if (rawTitle.length > MAX_GENERIC_SESSION_TITLE_LENGTH || rawContext.length > MAX_SESSION_CONTEXT_LENGTH) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const context = rawContext || null;
  // The id of the `techniques_search` card this tap came from, so the offer can
  // be resolved to what the person actually did with it. Absent on taps from
  // older cards and when the offer write failed — both mean "nothing to
  // resolve", never an error.
  const offerId = typeof body.offerId === "string" && body.offerId ? body.offerId : null;

  const userId = access.session.user.id;

  // A technique slug wins over a title: the two never arrive together from
  // the card, and a matched technique is the more specific request.
  let techniqueId: string | null = null;
  let techniqueName: string;
  let opener: string;
  // The facets the session sheet draws in its header and strip
  // (`session-technique.tsx`). Resolved here rather than fetched by the
  // client afterwards: this path already has the technique, so the sheet can
  // open with the whole thing on screen in one paint. Null for a generic
  // session, which has no catalogue technique behind it to describe.
  let technique: Awaited<ReturnType<typeof getSessionTechniqueSummaryById>> = null;
  if (techniqueSlug) {
    const resolved = await resolveTechniqueRef(techniqueSlug);
    if (!resolved) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    techniqueId = resolved.id;
    techniqueName = resolved.name;
    opener = techniqueSessionOpener(
      resolved.name,
      resolved.tagline,
      resolved.bestForSummary,
      context,
    );
    technique = await getSessionTechniqueSummaryById(resolved.id);
  } else {
    techniqueName = rawTitle || GENERIC_SESSION_FALLBACK_TITLE;
    opener = genericSessionOpener(techniqueName, context);
  }

  let started: Awaited<ReturnType<typeof launchSession>>;
  try {
    started = await launchSession(userId, { techniqueId, techniqueName, opener });
  } catch (err) {
    console.error("[chat] failed to start session thread", err);
    return NextResponse.json({ error: "start_failed" }, { status: 500 });
  }

  const url = `/sessions/${started.slug ?? started.id}`;

  // Close the loop on the offer that produced this tap. `wasChosen` on the
  // picked candidate is what makes `matchedCueId` pay off: a cue matched often
  // and chosen never is a cue attracting the wrong traffic, and can then be
  // deleted on evidence rather than on taste. Best-effort inside
  // `resolveTechniqueOffer` — analytics must never cost someone their session.
  if (offerId) {
    await resolveTechniqueOffer({
      offerId,
      outcome: techniqueId ? "started" : "started_generic",
      techniqueId: techniqueId ?? undefined,
      startedThreadId: started.id,
      // Scoped, like the dismiss route does. `offerId` arrives from the browser
      // on a card the user could have edited, and `resolveTechniqueOffer`'s
      // ownership predicate is the IDOR guard — omitting it here meant the
      // conversion path was the one place an offer id could be resolved
      // against someone else's row, while the decline path next to it was
      // guarded.
      userId: access.session.user.id,
    });
  }

  // The main thread's own record of this. A tap isn't a model turn, so
  // nothing else here persists anything — without this write the session
  // would be missing from the transcript entirely on the next reload, which
  // is the trace we most want to keep. Never fails the request: the session
  // itself is open and the sheet should still get to open on it.
  try {
    await appendSessionStartNotice(userId, {
      sessionThreadId: started.id,
      slug: started.slug,
      techniqueName,
      techniqueSlug: technique?.slug ?? null,
      resumed: started.resumed,
      opener: started.resumed ? null : opener,
      url,
    });
  } catch (err) {
    console.error("[chat] failed to record session start in the main thread", err);
  }

  // What the main thread was about when this session opened, composed after
  // the response so the sheet opens on time. `origin: conversation` because
  // this route is only ever reached from a card tapped inside a live exchange
  // — the brief is what they're saying *now*, and the prompt frames it that
  // way (buildSessionContextPrompt). Deliberately outside the try/catch above:
  // the notice write and the brief are independent, and one failing must not
  // skip the other.
  scheduleSessionContextBrief({
    userId,
    threadId: started.id,
    techniqueId,
    origin: "conversation",
    resumed: started.resumed,
  });

  // Shaped as the client's `SessionStart` (message-row.tsx) so the sheet can
  // open straight off the response, and carrying the same `toolCallId` the
  // persisted record uses so the optimistic row and the reloaded one are one
  // message rather than two.
  return NextResponse.json({
    toolCallId: sessionStartPartId(started.id),
    threadId: started.id,
    slug: started.slug,
    techniqueName,
    techniqueSlug: technique?.slug ?? null,
    technique,
    url,
    resumed: started.resumed,
    opener: started.resumed ? null : opener,
  });
}
