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
 * Takes an optional `messageId`. It can now: `appendUserTurn` persists the
 * user row under the id the browser generated, so the client *can* name the
 * exact message the card was raised on, and a confirm that lands while
 * another turn is in flight no longer risks marking the wrong row. Omitting
 * it falls back to the thread's newest user message, which is what the card's
 * dismiss-on-send behaviour made a safe default before ids lined up.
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
  let messageId: unknown;
  try {
    ({ threadId, messageId } = (await req.json()) as { threadId?: unknown; messageId?: unknown });
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (typeof threadId !== "string" || threadId.length === 0) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const marked = await markTopicBoundary(
    access.session.user.id,
    threadId,
    typeof messageId === "string" && messageId.length > 0 ? messageId : undefined,
  );
  if (!marked) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ id: marked.id });
}
