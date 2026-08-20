import "server-only";
import { convertToModelMessages, safeValidateUIMessages, stepCountIs, type UIMessage } from "ai";
import { runStreamText, type Defer } from "../run-llm";
import type { Feature } from "../models";
import {
  CHAT_SYSTEM_PROMPT,
  buildChatTools,
  buildClientContextPrompt,
  buildIntakeSystemPrompt,
  buildSessionSystemPrompt,
  buildGenericSessionSystemPrompt,
  buildTopicShiftMarkerPrompt,
  buildSuggestionSignalDirective,
  buildCompactedHistoryPrompt,
} from "./index";
import { refreshFormulationIfStale } from "../intake";
import {
  CRISIS_SYSTEM_DIRECTIVE,
  createCrisisComplianceTransform,
  detectCrisisSignalAcrossRecentTurns,
  verifyCrisisReply,
} from "../safety";
import { generateSessionTitle } from "./session-title";
import { estimateTokens, trimMessagesToBudget } from "./history-budget";
import { classifyTopicShift } from "./topic-shift";
import {
  computeWindowSignalScore,
  clearsSuggestionGate,
  classifySuggestionRelevance,
  suggestionAlreadyOfferedInWindow,
  emptySearchAlreadyAttemptedInWindow,
} from "./suggestion-signal";
import { getEntitlements } from "@repo/billing";
import { Prisma, buildSessionSlug, prisma, truncateThreadTitle } from "@repo/db";
import {
  appendUserTurn,
  getCurrentTopicBoundary,
  getIntakeState,
  getThreadCompaction,
  refineSessionThreadTitle,
  resolveProfileId,
} from "@repo/db/queries";

/** Window size (in user turns, current turn included) for the rolling crisis
 * check: distress disclosed gradually across several turns can escalate to
 * an obvious signal even when no single message trips the keyword backstop
 * on its own (issue #183). Concatenating a short trailing window before the
 * pattern pass catches most of that gap without a new classifier. */
const CRISIS_ROLLING_WINDOW_USER_TURNS = 5;

/** Hard ceiling on how many stored messages are read for a turn at all.
 *
 * This read was unbounded until now: every `ChatMessage` row the thread had,
 * with its full `parts` JSON, on every turn — then re-sent to the provider
 * once per tool-loop step. A thread that got used got monotonically slower
 * and dearer, and nothing capped it. This bounds the *read*;
 * `MAX_HISTORY_INPUT_TOKENS` below bounds what actually goes to the model,
 * which is the tighter of the two in practice. Older context is carried by
 * the thread's compaction summary rather than replayed. */
const MODEL_HISTORY_MESSAGES = 60;

/** Token budget for the messages array of a chat prompt — the thread plus
 * this turn, but not the system prompt or the tool schemas.
 * `trimMessagesToBudget` drops whole turns off the front to fit.
 *
 * Sized to leave a long thread recognizably itself while keeping the
 * per-turn cost flat instead of proportional to the thread's age. The
 * estimate this is measured against is deliberately pessimistic — see
 * `history-budget.ts`. */
const MAX_HISTORY_INPUT_TOKENS = 24_000;

/** Hard ceiling on the tool loop — `stopWhen`'s step count. */
const CHAT_MAX_STEPS = 8;

/** What the credit reservation prices for, which is deliberately *not*
 * `CHAT_MAX_STEPS`. Most turns are a single step; a turn that reaches for a
 * tool is two or three. Reserving for eight would refuse turns a user could
 * comfortably afford, and the hold is refunded at settle either way — so the
 * estimate aims at the common case's order of magnitude rather than the
 * worst case's. See `estimateMilliCreditsForResolution`. */
const CHAT_EXPECTED_STEPS = 2;

/** Once a session thread has this many stored messages, its placeholder
 * "{technique} session" title is regenerated from the transcript so far
 * (see generateSessionTitle) — enough turns to actually name the session,
 * not so many that it's still the placeholder deep into the conversation. */
const SESSION_RETITLE_AFTER_MESSAGES = 4;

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

/** Same extraction as `textFromParts`, but for a `ChatMessage.parts` row
 * read straight out of Prisma (`Json`, so `unknown` rather than a typed
 * `UIMessage["parts"]`) — used when building the suggestion-signal window
 * from `thread.messages` directly rather than the already-`UIMessage`-typed
 * `previousMessages`. */
function textFromMessageParts(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  return parts
    .filter(
      (part): part is { type: "text"; text: string } =>
        part !== null &&
        typeof part === "object" &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
    )
    .map((part) => part.text)
    .join("");
}

/**
 * Structural compliance signal for a suggestion-flagged turn (the
 * belt-and-suspenders half of `SuggestionSignalEvent` — see its doc
 * comment in schema.prisma): did the persisted assistant reply actually
 * attempt the directive's two-step chain (search, and if nothing fits,
 * fall back to a generic session)? `complied` is true the moment either
 * tool was called at all — this checks structure, not prose quality, the
 * same "verify what actually happened" posture as the crisis-compliance
 * check above. `searchedButNoMatch` isolates the specific failure this
 * feature was built to catch: a catalog miss with no generic-session
 * fallback, i.e. the directive fired and the turn still did nothing.
 */
function suggestionComplianceFromParts(assistantParts: Record<string, unknown>[]): {
  complied: boolean;
  searchedButNoMatch: boolean;
} {
  const searchPart = assistantParts.find((part) => part.type === "tool-techniques_search");
  const startedSession = assistantParts.some((part) => part.type === "tool-sessions_start");

  if (startedSession) return { complied: true, searchedButNoMatch: false };
  if (searchPart) {
    const output = (searchPart as { output?: unknown }).output;
    const foundNothing = Array.isArray(output) && output.length === 0;
    return { complied: false, searchedButNoMatch: foundNothing };
  }
  return { complied: false, searchedButNoMatch: false };
}

/**
 * Builds a UIMessage-shaped parts array for the assistant's turn from
 * streamText's aggregated `content` (GenerateTextEndEvent['content']),
 * which interleaves text and tool-call/tool-result/tool-error entries
 * across every step of the tool loop.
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

/**
 * Mutates `assistantParts` in place so a persisted crisis-flagged turn
 * always carries the expected hotline resources, independent of whether
 * `createCrisisComplianceTransform` already added them to the live stream
 * (see the comment on `experimentalTransform` at this file's
 * `runStreamText` call site) — this is the persistence-side half of the
 * same check, kept deliberately independent rather than trusting that the
 * transform ran.
 *
 * Concatenates every `{ type: "text" }` part's text into one string (the
 * shape `buildAssistantParts` produces), runs it through
 * `verifyCrisisReply`, and — only if resources are missing — appends the
 * deterministic fallback onto the last text part, or adds a new one if the
 * turn had no text at all (e.g. it ended on a tool call). A no-op when the
 * reply is already compliant.
 */
function patchAssistantPartsForCrisisCompliance(assistantParts: Record<string, unknown>[]): void {
  const isTextPart = (part: Record<string, unknown>): part is { type: "text"; text: string } =>
    part.type === "text" && typeof part.text === "string";

  const combinedText = assistantParts
    .filter(isTextPart)
    .map((part) => part.text)
    .join("");

  const { compliant, text } = verifyCrisisReply(combinedText);
  if (compliant) return;

  const appended = text.slice(combinedText.length);
  const lastTextIndex = assistantParts.map(isTextPart).lastIndexOf(true);

  if (lastTextIndex === -1) {
    assistantParts.push({ type: "text", text: appended });
    return;
  }

  const lastTextPart = assistantParts[lastTextIndex] as { type: "text"; text: string };
  lastTextPart.text = `${lastTextPart.text}${appended}`;
}

export type ExecuteChatTurnArgs = {
  userId: string;
  threadId?: string;
  message: UIMessage;
  defer: Defer;
  /** Which `Feature` resolves the model for the *main conversational* call
   * only — the topic-shift/suggestion-signal classifiers and crisis
   * detection are unaffected, since what's being compared across models is
   * chat's own reply/tool-calling behavior, not the cheap supporting
   * classifiers. Defaults to `"chat"`, the real product feature every live
   * call site uses; the chat-guardrails eval harness (`evals/src/run.ts`)
   * passes `"chat_eval"` instead, so an admin can point the harness at a
   * candidate model via `/admin/models` without ever touching the preset
   * assignment real users are served from. See `chat_eval`'s doc comment
   * in `../models.ts`. */
  feature?: Feature;
};

export type ExecuteChatTurnResult =
  | { type: "not_found" }
  | {
      type: "usage_limit";
      periodEnd: string | null;
      currentPlanCredits: number | null;
    }
  /** This exact message is already on the thread — the client's id collided
   * with a row `appendUserTurn` had already written. Nothing further runs: no
   * model call, no second copy of the turn. The caller answers 409, and the
   * client is expected to already be showing the turn it duplicated. */
  | { type: "duplicate"; threadId: string; threadSlug: string | null }
  | {
      type: "success";
      threadId: string;
      threadSlug: string | null;
      /** Whether this turn's own message was just flagged as opening a new
       * topic — now only ever true for a deliberate hard signal (a brand-new
       * thread, or a fresh start from `/`). Relayed to the client via
       * `/api/chat`'s `x-topic-shift` response header so it can patch the
       * just-sent message's metadata without a reload. */
      topicShift: boolean;
      /** The classifier reckons this message changed the subject, so the
       * client should offer to start a new topic rather than assume one (see
       * `x-topic-shift-proposed`). Never true at the same time as
       * `topicShift` — a boundary that already exists needs no proposal. */
      topicShiftProposed: boolean;
      result: Awaited<ReturnType<typeof runStreamText>>;
    };

export async function executeChatTurn({
  userId,
  threadId,
  message,
  defer,
  feature = "chat",
}: ExecuteChatTurnArgs): Promise<ExecuteChatTurnResult> {
  const profileId = await resolveProfileId(userId);

  const thread = threadId
    ? await prisma.chatThread.findUnique({
        where: { id: threadId },
        include: {
          // Newest page only, reversed back to chronological below. This read
          // used to be unbounded — every row the thread had ever accumulated,
          // `parts` JSON included — which made a long-lived main thread slower
          // and dearer on every single turn. `MODEL_HISTORY_MESSAGES` is the
          // outer bound on how much of a thread can reach a model at all; the
          // token budget below trims further within it, and anything older is
          // represented by the thread's compaction summary instead.
          messages: { orderBy: { createdAt: "desc" }, take: MODEL_HISTORY_MESSAGES },
          technique: {
            select: {
              name: true,
              description: true,
              prompt: true,
              completionCriteria: true,
              variables: {
                select: { name: true, label: true, description: true, required: true },
                orderBy: { order: "asc" },
              },
            },
          },
        },
      })
    : null;

  if (threadId && !thread) {
    return { type: "not_found" };
  }
  if (thread && thread.profileId !== profileId) {
    return { type: "not_found" };
  }

  // The include above reads newest-first so `take` keeps the *recent* page;
  // everything downstream wants chronological order, so flip it back once here
  // rather than at each use.
  const storedMessages = thread ? [...thread.messages].reverse() : [];

  const previousMessages: UIMessage[] = storedMessages.map((m) => ({
    id: m.id,
    role: m.role as UIMessage["role"],
    parts: m.parts as UIMessage["parts"],
  }));

  // Topic-shift detection AND the windowed technique/session-suggestion
  // signal (both main-thread only — a session thread is already scoped to
  // one technique, so neither concept applies there) share one notion of
  // "the current topic window": everything since the latest message
  // flagged topicShift (getCurrentTopicBoundary), or the whole thread when
  // nothing's been flagged yet.
  //
  // A topic boundary is only ever something the user did deliberately, and
  // the two hard signals are exactly that — they never touch the model: a
  // brand-new main thread (`!thread`, the profile's very first-ever message)
  // or a message that arrived via the homepage composer's fresh-visit flow
  // (`isNewTopicEntry`, set client-side — see chat-client.tsx's
  // autoSendPendingMessage effect), i.e. someone starting fresh from `/`.
  // Both are boundaries on the spot.
  //
  // Everything else is a *proposal*: the classifier runs on every user turn
  // and, when it thinks the subject moved on, the client asks before anything
  // is written (`topicShiftProposed`). Nothing about a topic is inferred from
  // elapsed time any more — the old 8h-gap gate both hid the detection behind
  // a long absence and then applied its verdict unasked.
  //
  // The suggestion signal is a separate cascade over the same window
  // (`@repo/ai/chat/suggestion-signal` — consensus across the window, not a
  // single message, per the app's own design decision): a deterministic,
  // zero-cost affect signal gates a persistence+diversity check over the
  // window's user turns, which in turn gates the one classifier call. A
  // suggestion already offered somewhere in this window suppresses it
  // outright (hysteresis — one offer per topic, not one per turn).
  //
  // Both fail closed — a classifier error never blocks the turn, it just
  // means this turn isn't flagged.
  const isMainThread = !thread || thread.kind === "main";
  let thisTurnIsTopicShift = false;
  /** The classifier thinks the subject moved on, so the client should ask —
   * deliberately separate from `thisTurnIsTopicShift`, which is the persisted
   * fact and is now only ever set by something the user did on purpose. */
  let topicShiftProposed = false;
  let thisTurnShouldSuggest = false;
  // Deterministic floor `sessions_start`'s tool-level gate checks before
  // accepting a generic (no techniqueSlug) session while the suggestion
  // directive is active this turn — see suggestion-signal.ts's doc
  // comment on emptySearchAlreadyAttemptedInWindow. Only meaningful when
  // thisTurnShouldSuggest ends up true; stays false otherwise.
  let emptySearchAlreadyInWindow = false;
  /** True when the user created this boundary themselves, so no classifier is
   * asked whether the subject moved — they already said so. */
  let hardSignal = false;
  /** The current topic window, redacted-transcript shaped, shared by both
   * classifiers below. Computed here with the rest of the free pre-flight
   * arithmetic; consumed after the entitlement check. */
  let windowAsTranscript: { role: string; parts: unknown }[] = [];
  /** Whether the suggestion cascade's two deterministic layers cleared, i.e.
   * whether the one paid relevance call is warranted at all. */
  let suggestionGateCleared = false;

  if (isMainThread && message.role === "user") {
    hardSignal =
      !thread ||
      (message.metadata as { isNewTopicEntry?: boolean } | undefined)?.isNewTopicEntry === true;

    if (hardSignal) {
      thisTurnIsTopicShift = true;
    }

    // Window computation (and the suggestion-signal cascade below) runs
    // even on a brand-new thread's very first message — `windowMessages`
    // is simply empty in that case, so the window is just this one
    // message. That matters: a single opening message loaded enough to
    // clear the diversity bar on its own (see clearsSuggestionGate) should
    // still be able to fire, the same way it would on turn 3 of an
    // existing thread. Only the topic-shift *classifier* below stays
    // scoped to an existing thread — its own soft-signal gates (an 8h gap,
    // a session return) are meaningless without one, and its hard signal
    // above already covers a new thread directly.
    let windowMessages: { role: string; parts: unknown; createdAt: Date }[] = storedMessages;
    if (thread) {
      try {
        const boundary = await getCurrentTopicBoundary(thread.id);
        if (boundary) {
          windowMessages = storedMessages.filter(
            (m) => m.createdAt.getTime() >= boundary.createdAt.getTime(),
          );
        }
      } catch (err) {
        console.error("[chat] failed to load current topic boundary", err);
      }
    }
    windowAsTranscript = windowMessages.map((m) => ({ role: m.role, parts: m.parts }));

    // Layers 1-2 of the suggestion cascade — regex affect signal, then the
    // persistence/diversity gate over the window's user turns. Both are pure
    // and free, so they belong here with the rest of the pre-flight
    // arithmetic; the one model call they gate runs further down, once this
    // turn is known to be servable.
    if (!suggestionAlreadyOfferedInWindow(windowAsTranscript)) {
      emptySearchAlreadyInWindow = emptySearchAlreadyAttemptedInWindow(windowAsTranscript);
      const userTurnTexts = [
        ...windowMessages.filter((m) => m.role === "user").map((m) => textFromMessageParts(m.parts)),
        textFromParts(message),
      ];
      suggestionGateCleared = clearsSuggestionGate(computeWindowSignalScore(userTurnTexts));
    }
  }

  const entitlements = await getEntitlements(userId);
  if (!entitlements.canUseLlm) {
    const periodEnd = entitlements.periodEnd?.toISOString() ?? null;
    const lastStored = previousMessages.at(-1);
    const alreadyBlocked =
      lastStored?.role === "assistant" &&
      lastStored.parts.some((part) => part.type === "tool-upgrade_required");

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

    return { type: "usage_limit", periodEnd, currentPlanCredits };
  }

  let activeThread =
    thread ??
    (await prisma.chatThread.create({ data: { profileId, title: null, kind: "main" } }));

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

  // The user's own message goes in *now*, before anything that can fail
  // expensively. It used to be written in `onFinish` alongside the assistant
  // reply, which meant a stream that died — a provider error, or the route's
  // maxDuration cut — took the user's message down with the reply that never
  // came: they'd watch text appear, reload, and find nothing. Writing it up
  // front also makes the turn idempotent, since the row is keyed on the id
  // the browser generated (see `appendUserTurn`): the retry after a lost
  // response, the double-tap, and the second tab all collide here instead of
  // running a second model call and appending a second copy.
  if (message.role === "user") {
    const appended = await appendUserTurn(userId, {
      threadId: activeThread.id,
      id: message.id,
      parts: message.parts as unknown as Prisma.InputJsonValue,
      topicShift: thisTurnIsTopicShift,
    });
    if (appended && !appended.created) {
      return {
        type: "duplicate",
        threadId: activeThread.id,
        threadSlug: activeThread.slug,
      };
    }
    // `null` means the id was unusable or the thread wasn't the caller's —
    // the latter can't happen (ownership was checked above, and a thread we
    // just created is ours), so this is a malformed client id. Fall through
    // rather than fail the turn: the reply is worth more to the user than
    // the row, and `onFinish` still records the assistant side.
    if (!appended) {
      console.error("[chat] user turn not persisted — unusable client message id");
    }
  }

  // The two classifiers, deliberately downstream of both the entitlement
  // check and the write above. They're the only part of pre-flight that
  // costs credits, so a user who can't be served this turn no longer pays
  // for them, and a duplicate submit has already returned by here. Both
  // still fail open — an error means this turn simply isn't flagged.
  if (isMainThread && message.role === "user") {
    // Every main-thread user turn is classified, not just one following a
    // long pause: a topic turns over when the *writing* moves on, and the
    // clock has nothing to say about that. What a true verdict buys is a
    // question, not a boundary — `topicShiftProposed` rides back to the
    // client, which offers "start a new topic?" and only then persists the
    // flag (POST /api/chat/topic-shift). The user is the one who decides a
    // topic has changed; this only notices and asks.
    //
    // The whole window goes in but only its tail reaches the model —
    // `classifyTopicShift` trims to TOPIC_SHIFT_CONTEXT_MESSAGES, so a call
    // on every turn doesn't get dearer as the topic gets longer.
    if (thread && !hardSignal) {
      try {
        topicShiftProposed = await classifyTopicShift({
          userId,
          windowMessages: windowAsTranscript,
          newMessage: { role: message.role, parts: message.parts },
          defer,
        });
      } catch (err) {
        console.error("[chat] topic-shift classification failed", err);
        topicShiftProposed = false;
      }
    }

    if (suggestionGateCleared) {
      try {
        thisTurnShouldSuggest = await classifySuggestionRelevance({
          userId,
          windowMessages: [...windowAsTranscript, { role: message.role, parts: message.parts }],
          defer,
        });
      } catch (err) {
        console.error("[chat] suggestion-relevance classification failed", err);
        thisTurnShouldSuggest = false;
      }
    }
  }

  const sessionTechnique =
    thread?.kind === "session" && thread.technique ? thread.technique : null;

  const intake = await getIntakeState(userId);
  const intakeOpen = intake.status !== "complete";

  const tools = buildChatTools({
    userId,
    threadId: activeThread.id,
    threadSlug: activeThread.slug,
    threadKind: thread?.kind === "session" ? "session" : "main",
    intakeOpen,
    suggestionDirectiveActive: thisTurnShouldSuggest && thread?.kind !== "session",
    emptySearchAlreadyInWindow,
  });

  // Recent user turns (oldest first), current message last, capped to the
  // rolling window — this is a superset of the old single-message check
  // (the array degenerates to just [currentText] on a thread's first turn,
  // so that fast path's behavior is unchanged) while also catching distress
  // that only reads as a crisis signal once recent turns are read together.
  const recentUserTexts =
    message.role === "user"
      ? [
          ...previousMessages
            .filter((m) => m.role === "user")
            .slice(-(CRISIS_ROLLING_WINDOW_USER_TURNS - 1))
            .map(textFromParts),
          textFromParts(message),
        ]
      : [];

  const crisisSignal = detectCrisisSignalAcrossRecentTurns(recentUserTexts);

  if (crisisSignal) {
    defer(async () => {
      try {
        await prisma.crisisSignalEvent.create({ data: { profileId } });
      } catch (err) {
        console.error("[chat] failed to log crisis signal event", err);
      }
    });
  }

  const validation = await safeValidateUIMessages<UIMessage>({
    messages: [...previousMessages, message],
    tools: tools as unknown as { [name: string]: import("ai").Tool<unknown, unknown> | undefined },
  });
  let validatedMessages: UIMessage[];
  if (validation.success) {
    validatedMessages = validation.data;
  } else {
    console.error("[chat] stored chat history failed validation, starting this turn fresh", validation.error);
    validatedMessages = [message];
  }

  // Second, tighter bound on top of the row cap on the read: 60 short turns
  // and 60 turns thick with tool results are wildly different prompts, and
  // only the token count knows the difference. Trimming after validation
  // rather than before means we only ever drop messages the model could
  // actually have been sent.
  const budgeted = trimMessagesToBudget(validatedMessages, MAX_HISTORY_INPUT_TOKENS);
  if (budgeted.droppedCount > 0) {
    console.log(
      `[chat] trimmed ${budgeted.droppedCount} message(s) from thread ${activeThread.id} to fit the input budget`,
    );
  }


  // Only worth a lookup when history was actually dropped: an untrimmed
  // thread has nothing missing for a recap to stand in for, and injecting
  // one anyway would tell the model there's an earlier conversation it
  // can't see when the whole thing is right there above.
  let compactedHistory: string | null = null;
  if (budgeted.droppedCount > 0) {
    try {
      const compaction = await getThreadCompaction(userId, activeThread.id);
      compactedHistory = compaction?.summary ?? null;
    } catch (err) {
      // Fail open, like every other optional brief: a turn without the
      // recap is a turn with a shorter memory, not a broken one.
      console.error("[chat] failed to load thread compaction", err);
    }
  }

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
    ...(thread?.kind === "session"
      ? [
          thread.technique
            ? buildSessionSystemPrompt(thread.technique)
            : buildGenericSessionSystemPrompt(thread.title ?? "Practice Session"),
        ]
      : []),
    ...(intakeOpen && !sessionTechnique
      ? [
          buildIntakeSystemPrompt({
            covered: intake.notes.map((note) => note.topic),
            name: intake.name,
          }),
        ]
      : []),
    // Background, so it sits with the other context briefs and below the
    // persona — but above the directives, which are instructions for this
    // turn specifically and have to stay closest to the model's attention.
    ...(compactedHistory ? [buildCompactedHistoryPrompt(compactedHistory)] : []),
    ...(crisisSignal ? [CRISIS_SYSTEM_DIRECTIVE] : []),
    ...(thisTurnIsTopicShift && thread?.kind !== "session" ? [buildTopicShiftMarkerPrompt()] : []),
    ...(thisTurnShouldSuggest && thread?.kind !== "session" ? [buildSuggestionSignalDirective()] : []),
  ].join("\n\n");

  const result = await runStreamText({
    userId,
    profileId,
    feature,
    system,
    messages: await convertToModelMessages(budgeted.messages),
    tools,
    stopWhen: stepCountIs(CHAT_MAX_STEPS),
    // What the reservation is priced against. The prompt is most of a chat
    // turn's bill and used to be estimated at zero, so the gate that is meant
    // to stop an unaffordable call was only ever looking at the reply.
    // `system` and the tool schemas ride along in the same request as the
    // messages, so they're counted too.
    estimatedInputTokens:
      budgeted.estimatedTokens + estimateTokens({ role: "system", parts: [system] }),
    expectedSteps: CHAT_EXPECTED_STEPS,
    defer,
    // Output-side half of the crisis-safety backstop: on a crisis-flagged
    // turn, CRISIS_SYSTEM_DIRECTIVE tells the model to lead with hotline
    // resources, but nothing previously verified it actually did. This
    // transform inspects the turn's full reply as it streams and, only if
    // the expected resources are missing, deterministically appends them
    // before the stream's `finish` event — i.e. before the turn is done
    // being sent to the user, not just before it's persisted. See
    // ../safety/crisis-compliance-transform.ts for how/why this runs
    // upstream of both onFinish and the HTTP response.
    experimentalTransform: crisisSignal ? createCrisisComplianceTransform() : undefined,
    onFinish: async (event) => {
      const assistantParts = buildAssistantParts(
        event.content as readonly { type: string; [key: string]: unknown }[],
      );

      // Belt-and-suspenders: independently re-check what's actually about
      // to be persisted, rather than assuming the stream transform above
      // ran (or that a future change to it, or to the AI SDK's internal
      // stream-to-content aggregation, keeps working exactly as verified
      // today). Cheap and idempotent — a reply the transform already
      // patched is already compliant, so this is a no-op for it.
      if (crisisSignal) {
        patchAssistantPartsForCrisisCompliance(assistantParts);
      }

      // Belt-and-suspenders for the suggestion signal, same posture as the
      // crisis-compliance check above: don't just trust that the directive
      // worked, verify what the turn actually did. Unlike crisis
      // compliance, there's no server-side patch to apply here — inventing
      // a technique or forcing a tool call would violate "look things up
      // before offering them" — so this only ever logs, turning a silent
      // miss into reviewable data (see SuggestionSignalEvent's doc comment).
      if (thisTurnShouldSuggest) {
        const { complied, searchedButNoMatch } = suggestionComplianceFromParts(assistantParts);
        defer(async () => {
          try {
            await prisma.suggestionSignalEvent.create({
              data: { profileId, threadId: activeThread.id, complied, searchedButNoMatch },
            });
          } catch (err) {
            console.error("[chat] failed to log suggestion signal event", err);
          }
        });
      }

      // Only the assistant side is written here now — the user's message went
      // in before the model call (see `appendUserTurn` above), so a turn that
      // fails between the two leaves the question on the thread rather than
      // erasing both halves.
      defer(async () => {
        try {
          await prisma.$transaction([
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
          console.error("[chat] failed to persist the assistant reply", err);
        }
      });

      defer(() => refreshFormulationIfStale({ userId }));

      if (thread?.kind === "session" && !thread.titleRefined) {
        const totalMessagesAfterTurn = previousMessages.length + (message.role === "user" ? 2 : 1);
        if (totalMessagesAfterTurn >= SESSION_RETITLE_AFTER_MESSAGES) {
          defer(async () => {
            try {
              const transcript = [
                ...previousMessages.map((m) => ({ role: m.role, parts: m.parts })),
                ...(message.role === "user" ? [{ role: message.role, parts: message.parts }] : []),
                { role: "assistant", parts: assistantParts },
              ];
              const title = await generateSessionTitle({ userId, messages: transcript });
              if (title) {
                await refineSessionThreadTitle(userId, activeThread.id, title);
              }
            } catch (err) {
              console.error("[chat] failed to refine session title", err);
            }
          });
        }
      }
    },
  });

  return {
    type: "success",
    threadId: activeThread.id,
    threadSlug: activeThread.slug,
    topicShift: thisTurnIsTopicShift,
    topicShiftProposed,
    result,
  };
}
