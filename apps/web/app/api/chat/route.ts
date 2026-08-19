import { NextResponse, after } from "next/server";
import { type UIMessage } from "ai";
import { executeChatTurn } from "@repo/ai/chat";
import { checkAppAccess } from "@/lib/require-app-access";

export const maxDuration = 120;

export async function POST(req: Request) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const userId = access.session.user.id;

  const body: { threadId?: string; message: UIMessage } = await req.json();
  const { message, threadId } = body;

  let turnResult;
  try {
    turnResult = await executeChatTurn({
      userId,
      threadId,
      message,
      defer: (task) => after(task),
    });
  } catch (err) {
    console.error("[chat] failed to start model stream", err);
    return new NextResponse("Something went wrong sending that message. Please try again.", { status: 500 });
  }

  if (turnResult.type === "not_found") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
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
    topicShiftProposed,
    result,
  } = turnResult;

  result.consumeStream();

  return result.toUIMessageStreamResponse({
    headers: {
      "x-thread-id": activeThreadId,
      "x-topic-shift": topicShift ? "1" : "0",
      // Not a boundary — an offer to make one. The client turns this into the
      // "start a new topic?" card; only confirming it writes anything.
      "x-topic-shift-proposed": topicShiftProposed ? "1" : "0",
    },
    messageMetadata: ({ part }) => ({
      threadId: activeThreadId,
      slug: activeThreadSlug,
      ...(part.type === "finish" && part.finishReason === "length" ? { truncated: true } : {}),
    }),
  });
}
