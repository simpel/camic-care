import { randomUUID } from "node:crypto";
import { NextResponse, after } from "next/server";
import { type UIMessage } from "ai";
import { executeChatTurn } from "@repo/ai/chat";
import { checkAppAccess } from "@/lib/require-app-access";
import type { ChatErrorCode } from "@/src/features/chat/chat-errors";

export const maxDuration = 120;

export async function POST(req: Request) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const userId = access.session.user.id;

  let body: { threadId?: string; message?: UIMessage };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const { message, threadId } = body;

  // `message.id` is load-bearing now, not decoration: `executeChatTurn`
  // persists the user turn under it, which is what makes a resend idempotent.
  // A body without one can't be served safely, so reject it here rather than
  // silently falling back to a fresh id and re-answering the same message.
  if (!message || typeof message.id !== "string" || !message.id || !Array.isArray(message.parts)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  let turnResult;
  try {
    turnResult = await executeChatTurn({
      userId,
      threadId,
      message,
      // One id for everything this turn spends and logs — the reply, the
      // classifiers running beside it, and the signal events. Minted here
      // rather than inside `executeChatTurn` so it stays a property of the
      // request, and so a log line can be traced back to a single POST.
      turnId: randomUUID(),
      defer: (task) => after(task),
    });
  } catch (err) {
    console.error("[chat] failed to start model stream", err);
    // A code, not a sentence, and never `err`: `useChat` turns the body of
    // any non-OK response into `error.message`, so anything written here is
    // one render away from being on screen. The copy lives client-side in
    // `chat-errors.ts`.
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }

  if (turnResult.type === "not_found") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // The same message arrived twice — a double-tap, a second tab, or a retry
  // of a request whose response was lost. The turn it duplicates is already
  // on the thread, so there's nothing to stream back.
  if (turnResult.type === "duplicate") {
    return NextResponse.json(
      { error: "duplicate", threadId: turnResult.threadId, slug: turnResult.threadSlug },
      { status: 409 },
    );
  }

  if (turnResult.type === "usage_limit") {
    return NextResponse.json({
      error: "usage_limit",
      periodEnd: turnResult.periodEnd,
      currentPlanCredits: turnResult.currentPlanCredits,
    }, { status: 402 });
  }

  const {
    threadId: activeThreadId,
    threadSlug: activeThreadSlug,
    topicShift,
    topicShiftVerdict,
    result,
  } = turnResult;

  result.consumeStream();

  // Both topic signals ride on the message metadata rather than response
  // headers, which is what lets the classifier behind `topicShiftVerdict` run
  // concurrently with the stream: a header has to be decided before the body
  // starts, so putting it there forced a whole model round-trip in front of
  // the first token — for a card the client only shows once streaming has
  // finished anyway. Read at the finish part, the classifier has had the
  // entire reply's duration to answer, and `false` if it still hasn't.
  return result.toUIMessageStreamResponse({
    // The SDK's default for this hook returns the literal string "An error
    // occurred." — which is what a user saw when a stream broke, and is both
    // useless to them and the only thing standing between a raw provider
    // error and the screen. Mask it to a code (`runStreamText`'s own
    // `onError` has already logged the real one, with the feature name) and
    // let `chat-errors.ts` turn that into a sentence. Every `error`,
    // `tool-error`, and `tool-input-error` part goes through here, so this
    // must stay opaque: a tool's failure is never the user's to read.
    onError: () => JSON.stringify({ error: "turn_failed" satisfies ChatErrorCode }),
    messageMetadata: ({ part }) => ({
      threadId: activeThreadId,
      slug: activeThreadSlug,
      ...(part.type === "finish"
        ? {
            topicShift,
            // Not a boundary — an offer to make one. Only confirming it
            // through the card writes anything.
            topicShiftProposed: topicShiftVerdict.proposed,
            ...(part.finishReason === "length" ? { truncated: true } : {}),
          }
        : {}),
    }),
  });
}
