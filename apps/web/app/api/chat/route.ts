import { headers } from "next/headers";
import { NextResponse, after } from "next/server";
import { convertToModelMessages, stepCountIs, type UIMessage } from "ai";
import { runStreamText } from "@repo/ai";
import { CHAT_SYSTEM_PROMPT, buildChatTools } from "@repo/ai/chat";
import { NotSubscribedError, TokenLimitError, assertLlmAllowed } from "@repo/billing";
import { Prisma, buildSessionSlug, prisma } from "@repo/db";
import { auth } from "@/lib/auth";

export const maxDuration = 120;

const TITLE_MAX_LENGTH = 60;

/** Truncates a user message's text into a short thread title. */
function titleFrom(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= TITLE_MAX_LENGTH) return trimmed;
  return `${trimmed.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}

function textFromParts(message: UIMessage): string {
  return message.parts
    .filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("");
}

/**
 * The client resends its whole local message history on every turn. If a
 * previous turn was interrupted mid-stream (a quick follow-up message, a
 * page reload), that history can carry a live "reasoning" part with empty
 * text but a real provider-specific encrypted payload — a shape
 * convertToModelMessages' schema rejects (AI_InvalidPromptError), which
 * crashes the request before any response ever streams back, leaving the
 * client stuck showing a loading state forever. Reasoning isn't needed for
 * cross-turn continuity here (buildAssistantParts below never persists it
 * either), so any non-text/non-tool part is dropped before conversion
 * rather than validated/repaired. A message left with zero parts (one that
 * was only ever a reasoning stub) is dropped entirely.
 */
function sanitizeForModel(messages: UIMessage[]): UIMessage[] {
  return messages
    .map((message) => ({
      ...message,
      parts: message.parts.filter(
        (part) => part.type === "text" || part.type === "dynamic-tool" || part.type.startsWith("tool-"),
      ),
    }))
    .filter((message) => message.parts.length > 0);
}

/**
 * Builds a UIMessage-shaped parts array for the assistant's turn from
 * streamText's aggregated `content` (GenerateTextEndEvent['content']),
 * which interleaves text and tool-call/tool-result/tool-error entries
 * across every step of the tool loop. Each tool-call is inserted at the
 * position it occurred and then patched in place once its matching
 * tool-result/tool-error arrives (by toolCallId), so the stored order
 * matches when things actually happened rather than grouping all text
 * before all tool activity. The resulting shape looks like a real
 * assistant ToolUIPart (`tool-<name>`, `state`, `input`, `output`) rather
 * than the raw step-content shape.
 *
 * Reasoning/file/source content isn't persisted — this app's tools and
 * model don't produce them, and keeping the stored shape simple is enough
 * for this MVP (chat-client only renders text + tool-status lines).
 */
function buildAssistantParts(
  content: readonly { type: string; [key: string]: unknown }[],
): Record<string, unknown>[] {
  const parts: Record<string, unknown>[] = [];
  const indexByCallId = new Map<string, number>();

  for (const item of content) {
    if (item.type === "text" && typeof item.text === "string") {
      parts.push({ type: "text", text: item.text });
      continue;
    }

    if (item.type === "tool-call") {
      const toolCallId = item.toolCallId as string;
      const index =
        parts.push({
          type: `tool-${item.toolName as string}`,
          toolCallId,
          state: "input-available",
          input: item.input,
        }) - 1;
      indexByCallId.set(toolCallId, index);
      continue;
    }

    if (item.type === "tool-result" || item.type === "tool-error") {
      const toolCallId = item.toolCallId as string;
      const updated =
        item.type === "tool-result"
          ? {
              type: `tool-${item.toolName as string}`,
              toolCallId,
              state: "output-available",
              input: item.input,
              output: item.output,
            }
          : {
              type: `tool-${item.toolName as string}`,
              toolCallId,
              state: "output-error",
              input: item.input,
              errorText: String(item.error ?? "Tool call failed"),
            };
      const index = indexByCallId.get(toolCallId);
      if (index !== undefined) {
        parts[index] = updated;
      } else {
        parts.push(updated);
      }
    }
  }

  return parts;
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  try {
    await assertLlmAllowed(userId);
  } catch (err) {
    if (err instanceof NotSubscribedError) {
      return NextResponse.json({ error: "not_subscribed" }, { status: 403 });
    }
    if (err instanceof TokenLimitError) {
      return NextResponse.json(
        { error: "token_limit", periodEnd: err.periodEnd },
        { status: 402 },
      );
    }
    throw err;
  }

  const body: { threadId?: string; messages: UIMessage[] } = await req.json();
  const { messages } = body;

  const thread = body.threadId
    ? await prisma.chatThread.findUnique({ where: { id: body.threadId } })
    : null;

  if (body.threadId && !thread) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  // IDOR guard: a threadId belonging to another user must 404, not leak
  // via a 403 (which would confirm the id exists).
  if (thread && thread.userId !== userId) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let activeThread =
    thread ?? (await prisma.chatThread.create({ data: { userId, title: null } }));

  const lastUserMessage = [...messages].reverse().find((m) => m.role === "user");

  // Set title + slug as soon as a brand-new thread has its first message,
  // rather than waiting for onFinish — this lets the client learn the
  // permalink slug (via messageMetadata below) without waiting for the
  // model's response to finish streaming.
  if (!thread && lastUserMessage) {
    const title = titleFrom(textFromParts(lastUserMessage)) || null;
    if (title) {
      activeThread = await prisma.chatThread.update({
        where: { id: activeThread.id },
        data: { title, slug: buildSessionSlug(title, activeThread.id) },
      });
    }
  }

  let result: Awaited<ReturnType<typeof runStreamText>>;
  try {
    result = await runStreamText({
      userId,
      feature: "chat",
      system: CHAT_SYSTEM_PROMPT,
      messages: await convertToModelMessages(sanitizeForModel(messages)),
      tools: buildChatTools(userId, activeThread.id, activeThread.slug),
      stopWhen: stepCountIs(8),
      defer: (task) => after(task),
      onFinish: async (event) => {
        const assistantParts = buildAssistantParts(
          event.content as readonly { type: string; [key: string]: unknown }[],
        );

        after(async () => {
          try {
            await prisma.$transaction([
              ...(lastUserMessage
                ? [
                    prisma.chatMessage.create({
                      data: {
                        threadId: activeThread.id,
                        role: "user",
                        parts: lastUserMessage.parts as unknown as Prisma.InputJsonValue,
                      },
                    }),
                  ]
                : []),
              prisma.chatMessage.create({
                data: {
                  threadId: activeThread.id,
                  role: "assistant",
                  parts: assistantParts as unknown as Prisma.InputJsonValue,
                },
              }),
              prisma.chatThread.update({
                where: { id: activeThread.id },
                data: { updatedAt: new Date() },
              }),
            ]);
          } catch (err) {
            console.error("[chat] failed to persist messages", err);
          }
        });
      },
    });
  } catch (err) {
    // Anything that fails before the stream starts (e.g. a malformed
    // history part) would otherwise crash the request with no response
    // body the client can parse — useChat then never learns the call
    // failed and sits in "submitted"/"streaming" forever. A plain-text
    // body here deliberately isn't the `{ error: "..." }` JSON shape used
    // above: it makes JSON.parse in the client's parseError throw, so it
    // falls through to the generic error banner with this message instead
    // of silently dropping the parsed-but-unrecognized error code.
    console.error("[chat] failed to start model stream", err);
    return new NextResponse("Something went wrong sending that message. Please try again.", { status: 500 });
  }

  // `x-thread-id` is set for completeness/debugging, but the default
  // fetch-based transport (DefaultChatTransport) doesn't surface response
  // headers back to useChat — so the client actually reads the thread id
  // off each streamed message's `metadata.threadId` instead (set below via
  // `messageMetadata`), which useChat does expose.
  return result.toUIMessageStreamResponse({
    headers: { "x-thread-id": activeThread.id },
    messageMetadata: () => ({ threadId: activeThread.id, slug: activeThread.slug }),
  });
}
