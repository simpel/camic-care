import { randomUUID } from "node:crypto";
import { NextResponse, after } from "next/server";
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { executeChatTurn, offerPart } from "@repo/ai/chat";
import { getMainThread } from "@repo/db/queries";
import { requireApiUser } from "@/lib/api-route";
import type { ChatErrorCode } from "@/src/features/chat/chat-errors";

export const maxDuration = 120;

type ChatRequestBody = {
  threadId?: string;
  message?: UIMessage;
  /** The message answers the opening on screen (see `executeChatTurn`). */
  answersOpening?: boolean;
  /** "Try again" on a message whose reply never came. */
  retry?: boolean;
};

/** Codes only, never a sentence or the error itself: `useChat` hands the body
 * of a failed response to the client as `error.message`. The words are in
 * `chat-errors.ts`. */
function failure(error: ChatErrorCode, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

/** One turn, in the main chat or in a practice session. */
export async function POST(req: Request) {
  const user = await requireApiUser();
  if (!user.ok) return user.response;

  const body = (await req.json().catch(() => null)) as ChatRequestBody | null;
  const message = body?.message;
  // The id is what makes a resend idempotent: the turn is stored under it.
  if (!message || typeof message.id !== "string" || !message.id || !Array.isArray(message.parts)) {
    return failure("bad_request", 400);
  }

  // One id for everything this turn spends and logs, minted here so a log line
  // traces back to one request.
  const turnId = randomUUID();
  let turn;
  try {
    turn = await executeChatTurn({
      userId: user.userId,
      // A first message whose response was lost left a chat the browser never
      // heard about.
      threadId: body?.threadId ?? (await getMainThread(user.userId))?.id,
      message,
      answersOpening: body?.answersOpening === true,
      retry: body?.retry === true,
      turnId,
      defer: (task) => after(task),
    });
  } catch (err) {
    console.error("[chat] failed to start model stream", err);
    return failure("server_error", 500);
  }

  switch (turn.type) {
    case "not_found":
      return failure("not_found", 404);
    case "session_closed":
      return failure("session_closed", 409);
    case "duplicate":
      return failure("duplicate", 409);
    case "usage_limit":
      return NextResponse.json(
        {
          error: "usage_limit",
          periodEnd: turn.periodEnd,
          currentPlanCredits: turn.currentPlanCredits,
        },
        { status: 402 },
      );
  }

  const { threadId, topicShiftVerdict, offerCard, result } = turn;
  result.consumeStream();

  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      // Written by the server, before the reply is merged in. The decision
      // layer logged a probability for this offer, so whether it arrives can't
      // be up to the model.
      const offer = offerPart(offerCard, turnId);
      if (offer) writer.write(offer);

      writer.merge(
        toUIMessageStream({
          stream: result.stream,
          // Every stream and tool error passes through here on its way to the
          // browser, so it stays opaque.
          onError: () => JSON.stringify({ error: "turn_failed" satisfies ChatErrorCode }),
          // Metadata rather than headers, so the topic check can run beside the
          // reply instead of holding up its first word.
          messageMetadata: ({ part }) => ({
            threadId,
            ...(part.type === "finish"
              ? {
                  topicShiftProposed: topicShiftVerdict.proposed,
                  ...(part.finishReason === "length" ? { truncated: true } : {}),
                }
              : {}),
          }),
        }),
      );
    },
  });

  return createUIMessageStreamResponse({ stream });
}
