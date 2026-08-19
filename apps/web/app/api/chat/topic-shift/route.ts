import { NextResponse } from "next/server";
import { markTopicBoundary } from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";

/**
 * Commits a new topic boundary in the main thread — the write behind the
 * "start a new topic?" card (`new-topic-prompt.tsx`).
 *
 * Topics are user-created now: `executeChatTurn`'s classifier only ever
 * *proposes* one (relayed as `x-topic-shift-proposed`), and nothing is
 * persisted until someone taps through to here. Elapsed time never creates a
 * boundary at all any more.
 *
 * Takes no message id on purpose — `markTopicBoundary` marks the thread's
 * newest user message, since the row the browser is talking about was
 * assigned its own cuid server-side and the client has no way to name it. The
 * card is dismissed as soon as another message is sent, so the newest user
 * message is always the turn the card was raised on.
 *
 * Ownership-scoped inside `markTopicBoundary`, which treats a thread that
 * isn't the caller's as having nothing to mark — the same shape of IDOR guard
 * `/api/chat` and `/api/chat/history` use.
 */
export async function POST(req: Request) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let threadId: unknown;
  try {
    ({ threadId } = (await req.json()) as { threadId?: unknown });
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (typeof threadId !== "string" || threadId.length === 0) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const marked = await markTopicBoundary(access.session.user.id, threadId);
  if (!marked) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ id: marked.id });
}
