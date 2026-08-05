import { headers } from "next/headers";
import { NextResponse, after } from "next/server";
import { convertToModelMessages, safeValidateUIMessages, stepCountIs, type Tool, type UIMessage } from "ai";
import { runStreamText } from "@repo/ai";
import {
  CHAT_SYSTEM_PROMPT,
  buildChatTools,
  buildClientContextPrompt,
  buildIntakeSystemPrompt,
  buildSessionSystemPrompt,
} from "@repo/ai/chat";
import { refreshFormulationIfStale } from "@repo/ai/intake";
import { CRISIS_SYSTEM_DIRECTIVE, detectCrisisSignal } from "@repo/ai/safety";
import { getEntitlements } from "@repo/billing";
import { Prisma, buildSessionSlug, prisma, truncateThreadTitle } from "@repo/db";
import { getIntakeState, resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";

export const maxDuration = 120;

/** Age from a stored birth year, to the nearest year. Coarse on purpose:
 * the preface says "34", never a birthday, and a year is all that ever
 * reaches a model. */
function ageFromBirthYear(birthYear: number | null): number | null {
  if (birthYear === null) return null;
  return new Date().getFullYear() - birthYear;
}

function textFromParts(message: UIMessage): string {
  return message.parts
    .filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("");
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

  // Only the newest message is ever sent by the client (see chat-client.tsx's
  // prepareSendMessagesRequest) — the server is the source of truth for
  // history, loaded fresh from the DB below. This is the pattern the AI SDK
  // docs recommend over resending the client's whole local `messages` array
  // every turn: smaller requests, and no risk of a stale/interrupted client
  // state (e.g. a live "reasoning" part orphaned by a dropped stream)
  // poisoning every later turn until the page reloads.
  const body: { threadId?: string; message: UIMessage } = await req.json();
  const { message } = body;

  const profileId = await resolveProfileId(userId);

  const thread = body.threadId
    ? await prisma.chatThread.findUnique({
        where: { id: body.threadId },
        include: {
          messages: { orderBy: { createdAt: "asc" } },
          // Session threads answer against the technique's own brief (#117),
          // so it's loaded with the thread rather than in a second round
          // trip. Null for a main thread, which has no technique.
          technique: {
            select: { name: true, description: true, prompt: true, completionCriteria: true },
          },
        },
      })
    : null;

  if (body.threadId && !thread) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  // IDOR guard: a threadId belonging to another user must 404, not leak
  // via a 403 (which would confirm the id exists).
  if (thread && thread.profileId !== profileId) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const previousMessages: UIMessage[] = (thread?.messages ?? []).map((m) => ({
    id: m.id,
    role: m.role as UIMessage["role"],
    parts: m.parts as UIMessage["parts"],
  }));

  // Every signed-in user can chat now (no free/paid feature split, see
  // #113) — the only thing that can still block a turn is credits. The
  // triggering user message is never persisted (nothing above this point
  // has written it), and the response is a `tool-upgrade_required` part —
  // the same card the model's own tools render through — rather than a
  // stream, so a repeat send while at zero credits just gets it again.
  // Storage is idempotent: only inserted on the transition into this state
  // (the last stored message isn't already one of these), so 100 blocked
  // sends in a row don't write 100 rows — the point of persisting it at all
  // is so a reload still ends on it.
  const entitlements = await getEntitlements(userId);
  if (!entitlements.canUseLlm) {
    const periodEnd = entitlements.periodEnd?.toISOString() ?? null;
    const lastStored = previousMessages.at(-1);
    const alreadyBlocked =
      lastStored?.role === "assistant" &&
      lastStored.parts.some((part) => part.type === "tool-upgrade_required");

    // Tier names aren't distinguishing (every `PriceTier` is named "Credits
    // Subscription" — see upgrade-card.tsx), so the card identifies the
    // current plan by its monthly credit allotment instead, same as every
    // other plan-picker surface.
    const currentSubscription = await prisma.subscription.findUnique({
      where: { profileId },
      select: { tier: { select: { credits: true } } },
    });
    const currentPlanCredits = currentSubscription?.tier.credits ?? null;

    if (thread && !alreadyBlocked) {
      const returnPath =
        thread.kind === "session" ? `/sessions/${thread.slug ?? thread.id}` : "/";
      await prisma.$transaction([
        prisma.chatMessage.create({
          data: {
            threadId: thread.id,
            role: "assistant",
            parts: [
              {
                type: "tool-upgrade_required",
                toolCallId: `usage-limit-${thread.id}-${Date.now()}`,
                state: "output-available",
                input: {},
                output: { periodEnd, returnPath, currentPlanCredits },
              },
            ] as unknown as Prisma.InputJsonValue,
          },
        }),
        prisma.chatThread.update({ where: { id: thread.id }, data: { updatedAt: new Date() } }),
      ]);
    }

    return NextResponse.json({ error: "usage_limit", periodEnd, currentPlanCredits }, { status: 402 });
  }

  let activeThread =
    thread ??
    (await prisma.chatThread.create({ data: { profileId, title: null, kind: "main" } }));

  // Set title + slug as soon as a brand-new thread has its first message,
  // rather than waiting for onFinish — this lets the client learn the
  // permalink slug (via messageMetadata below) without waiting for the
  // model's response to finish streaming. Also links this profile's
  // mainThreadId lazily, once — set-if-null only, never overwrite, since
  // that's what actually enforces one main thread per profile (the DB
  // unique constraint alone only stops two profiles sharing one thread).
  if (!thread && message.role === "user") {
    const title = truncateThreadTitle(textFromParts(message)) || null;
    const [updatedThread] = await prisma.$transaction([
      title
        ? prisma.chatThread.update({
            where: { id: activeThread.id },
            data: { title, slug: buildSessionSlug(title, activeThread.id) },
          })
        : prisma.chatThread.findUniqueOrThrow({ where: { id: activeThread.id } }),
      prisma.profile.updateMany({
        where: { id: profileId, mainThreadId: null },
        data: { mainThreadId: activeThread.id },
      }),
    ]);
    activeThread = updatedThread;
  }

  // A brand-new thread is always a main thread (a session is only ever
  // spawned by sessions_start, which creates the row itself), so the session
  // surface keys off the *loaded* thread — the only one that can be a
  // session. `session_complete` is built only for those (#117).
  const sessionTechnique =
    thread?.kind === "session" && thread.technique ? thread.technique : null;

  // Who this person is, and how far the getting-to-know-you conversation has
  // got. One read, used for three things: gating the intake tools, prefacing
  // the turn with what they've already said, and deciding afterwards whether
  // the formulation needs regenerating.
  const intake = await getIntakeState(userId);
  const intakeOpen = intake.status !== "complete";

  const tools = buildChatTools({
    userId,
    threadId: activeThread.id,
    threadSlug: activeThread.slug,
    threadKind: thread?.kind === "session" ? "session" : "main",
    intakeOpen,
  });

  // Crisis-safety backstop: run the deterministic detector against the raw,
  // unredacted text of the latest user message (the same message we persist
  // below). On a positive signal we (1) log a content-free audit row — that
  // it fired, never what was said — and (2) append a per-turn directive so the
  // model reliably leads its reply with support resources. This is additive
  // emphasis for this one turn, not a replacement of the persona/guardrails,
  // and never a canned block: the model still writes the actual response.
  const crisisSignal =
    message.role === "user" ? detectCrisisSignal(textFromParts(message)) : false;

  if (crisisSignal) {
    after(async () => {
      try {
        await prisma.crisisSignalEvent.create({ data: { profileId } });
      } catch (err) {
        console.error("[chat] failed to log crisis signal event", err);
      }
    });
  }

  // Order matters: the persona first, then who this person is, then where
  // this particular conversation is (a technique session, or an intake still
  // in progress), then the crisis directive last so it always wins the turn
  // it fires on.
  //
  // The client context goes into *every* thread, sessions included — the
  // point of asking someone about their history once is that they never have
  // to introduce themselves again, and a practice session is exactly where
  // that would otherwise happen.
  const system = [
    CHAT_SYSTEM_PROMPT,
    ...(intake.formulation
      ? [
          buildClientContextPrompt({
            name: intake.name,
            age: ageFromBirthYear(intake.birthYear),
            pronouns: intake.pronouns,
            occupation: intake.occupation,
            formulation: intake.formulation,
          }),
        ]
      : []),
    ...(sessionTechnique ? [buildSessionSystemPrompt(sessionTechnique)] : []),
    // Intake belongs to the main thread only: someone who opened a session to
    // practise one technique didn't come to be interviewed.
    ...(intakeOpen && !sessionTechnique
      ? [
          buildIntakeSystemPrompt({
            covered: intake.notes.map((note) => note.topic),
            name: intake.name,
          }),
        ]
      : []),
    ...(crisisSignal ? [CRISIS_SYSTEM_DIRECTIVE] : []),
  ].join("\n\n");

  // Validates (and, on failure, discards) the DB-loaded history rather than
  // trusting it blindly — a defensive net against a stored row that
  // predates a parts-shape change or was written mid-interruption. Falls
  // back to just this turn's new message rather than an empty array so the
  // current turn is never silently lost.
  const validation = await safeValidateUIMessages<UIMessage>({
    messages: [...previousMessages, message],
    // ToolSet's zod-typed Tool<Input, Output> entries don't structurally
    // match the plain-UIMessage generic's expected Tool<unknown, unknown>
    // map — a TS-generics-only mismatch (this codebase uses plain UIMessage
    // rather than a fully custom-tooled UIMessage<...> throughout); the
    // same `tools` object still validates tool-call parts against their
    // real schemas at runtime.
    tools: tools as unknown as { [name: string]: Tool<unknown, unknown> | undefined },
  });
  let validatedMessages: UIMessage[];
  if (validation.success) {
    validatedMessages = validation.data;
  } else {
    console.error("[chat] stored chat history failed validation, starting this turn fresh", validation.error);
    validatedMessages = [message];
  }

  let result: Awaited<ReturnType<typeof runStreamText>>;
  try {
    result = await runStreamText({
      userId,
      feature: "chat",
      system,
      messages: await convertToModelMessages(validatedMessages),
      tools,
      stopWhen: stepCountIs(8),
      // Deliberately NOT passing `req.signal` here. Cancelling the provider
      // call on disconnect would stop us paying for tokens nobody reads, but
      // the AI SDK does not call `onFinish` on an aborted stream (only
      // `onAbort`, which carries steps rather than aggregated usage) — and
      // `onFinish` is the only place this turn gets metered and debited. So
      // aborting would just relocate the revenue leak instead of closing it:
      // we'd pay for a partial generation and bill nothing for it. Letting
      // the stream run to completion costs us the tail of an abandoned turn
      // but bills the user for all of it, which is the safe direction while
      // metering is post-hoc. Revisit in Phase 5 (reserve/settle), where a
      // held reservation makes billing a partial generation correct.
      defer: (task) => after(task),
      onFinish: async (event) => {
        const assistantParts = buildAssistantParts(
          event.content as readonly { type: string; [key: string]: unknown }[],
        );

        after(async () => {
          try {
            await prisma.$transaction([
              ...(message.role === "user"
                ? [
                    prisma.chatMessage.create({
                      data: {
                        threadId: activeThread.id,
                        role: "user",
                        parts: message.parts as unknown as Prisma.InputJsonValue,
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

        // Fold any intake writes this turn made into the preface the next
        // conversation reads. Deferred and self-silencing: the user already
        // has their reply, and a formulation that couldn't be regenerated
        // just stays stale until the next message. Cheap when there's nothing
        // to do — one flag read, no model call.
        after(() => refreshFormulationIfStale({ userId }));
      },
    });
  } catch (err) {
    // Anything that fails before the stream starts would otherwise crash
    // the request with no response body the client can parse — useChat
    // then never learns the call failed and sits in "submitted"/"streaming"
    // forever. A plain-text body here deliberately isn't the
    // `{ error: "..." }` JSON shape used above: it makes JSON.parse in the
    // client's parseError throw, so it falls through to the generic error
    // banner with this message instead of silently dropping the
    // parsed-but-unrecognized error code.
    console.error("[chat] failed to start model stream", err);
    return new NextResponse("Something went wrong sending that message. Please try again.", { status: 500 });
  }

  // `x-thread-id` is set for completeness/debugging, but the default
  // fetch-based transport (DefaultChatTransport) doesn't surface response
  // headers back to useChat — so the client actually reads the thread id
  // off each streamed message's `metadata.threadId` instead (set below via
  // `messageMetadata`), which useChat does expose.
  // On a client disconnect the AI SDK stops pulling from the underlying
  // stream by default, which means `onFinish` — the only place this turn
  // gets metered and debited (see run-llm.ts's `recordUsage`) — never runs,
  // even though the provider already billed us for whatever it had
  // generated. `consumeStream()` keeps draining the stream to completion
  // (or to the `abortSignal` above firing) regardless of whether a client is
  // still attached, so `onFinish` still fires. Deliberately not awaited: it
  // must not hold the response open, it just needs to keep running after the
  // response is returned.
  result.consumeStream();

  return result.toUIMessageStreamResponse({
    headers: { "x-thread-id": activeThread.id },
    // Called on both the `start` and `finish` parts, and the client merges
    // what each one returns — so the thread identity goes out immediately
    // (the client needs it to learn the permalink slug), and `truncated` is
    // added at the end only when the model stopped for lack of output budget
    // (`finishReason: "length"`) rather than because it was done. Without
    // that flag a reply cut mid-sentence is indistinguishable from a reply
    // that simply ended there; chat-client uses it to say so and offer to
    // continue.
    messageMetadata: ({ part }) => ({
      threadId: activeThread.id,
      slug: activeThread.slug,
      ...(part.type === "finish" && part.finishReason === "length" ? { truncated: true } : {}),
    }),
  });
}
