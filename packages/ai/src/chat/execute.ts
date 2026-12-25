import "server-only";
import { randomUUID } from "node:crypto";
import {
  convertToModelMessages,
  safeValidateUIMessages,
  stepCountIs,
  type StopCondition,
  type Tool,
  type ToolSet,
  type UIMessage,
} from "ai";
import { getEntitlements, UsageLimitError } from "@repo/billing";
import { Prisma, buildSessionSlug, prisma, truncateThreadTitle } from "@repo/db";
import {
  appendUserTurn,
  getPracticeSessionByThread,
  getThreadCompaction,
  resolveProfileId,
} from "@repo/db/queries";
import { refreshFormulationIfStale } from "../intake";
import type { Feature } from "../models";
import { runStreamText, type Defer } from "../run-llm";
import {
  CRISIS_SYSTEM_DIRECTIVE,
  createCrisisComplianceTransform,
  detectCrisisSignalAcrossRecentTurns,
} from "../safety";
import { textFromMessageParts } from "../summaries";
import { estimateTokens, trimMessagesToBudget } from "./history-budget";
import { recordOpening } from "./opening";
import { buildCompactedHistoryPrompt } from "./system-prompt";
import {
  buildAssistantParts,
  ensureCrisisResources,
  textFromUiMessage,
} from "./turn/assistant-parts";
import type { StoredMessage, TopicShiftVerdict, TurnContext } from "./turn/context";
import type { OfferCardPayload } from "./turn/decide-stage";
import { planMainTurn } from "./turn/main-turn";
import { planSessionTurn } from "./turn/session-turn";
import { endOnUsageLimit, isUsageLimitTurn } from "./turn/usage-limit";

/** User turns, this one included, read together by the crisis check. Distress
 * told a little at a time can add up to a clear signal no single message
 * carries (issue #183). */
const CRISIS_WINDOW_USER_TURNS = 5;

/** Most stored messages read for a turn. Bounds the query; the token budget
 * below bounds what reaches the model. Anything older is carried by the
 * thread's compaction recap. */
const HISTORY_MESSAGES = 60;

/** Token budget for the messages, not counting the system prompt or the tool
 * schemas. Keeps a turn's cost flat instead of growing with the thread. */
const MAX_HISTORY_INPUT_TOKENS = 24_000;

const MAX_STEPS = 8;

/** What the credit reservation prices for: the common case, not the ceiling.
 * Reserving for eight steps would refuse turns someone can easily afford, and
 * the hold is refunded at settle either way. */
const EXPECTED_STEPS = 2;

/** Ends the tool loop well inside the route's 120s `maxDuration`. Being killed
 * by the platform instead loses the reply: `onFinish` never fires. */
const STEP_DEADLINE_MS = 90_000;

/** Checked between steps, so a step already streaming finishes. */
function withinDeadline(budgetMs: number): StopCondition<ToolSet> {
  const deadline = Date.now() + budgetMs;
  return () => Date.now() >= deadline;
}

export type ExecuteChatTurnArgs = {
  userId: string;
  /** Omitted for someone's first message ever, which creates their main chat. */
  threadId?: string;
  message: UIMessage;
  /** This message answers the opening on screen, so the opening goes into the
   * thread first. */
  answersOpening?: boolean;
  /** They pressed "Try again": this message may already be stored, and is
   * answered if nothing has been yet. */
  retry?: boolean;
  defer: Defer;
  /** Ties together everything this turn spends and logs. */
  turnId?: string;
  /** Which `Feature` resolves the model for the reply itself. The eval harness
   * passes `"chat_eval"`, so a candidate model can be tested without touching
   * the preset real users are served from. */
  feature?: Feature;
};

export type ExecuteChatTurnResult =
  | { type: "not_found" }
  | { type: "usage_limit"; periodEnd: string | null; currentPlanCredits: number | null }
  /** The practice session this thread belongs to has ended. */
  | { type: "session_closed" }
  /** This exact message is already on the thread, so nothing ran. */
  | { type: "duplicate"; threadId: string }
  | {
      type: "success";
      threadId: string;
      /** Read when the stream finishes; see `TopicShiftVerdict`. */
      topicShiftVerdict: TopicShiftVerdict;
      /** The offer the decision layer placed on this turn. The route writes it
       * into the stream and `onFinish` stores it, so whether it reaches the
       * person never depends on the model. */
      offerCard: OfferCardPayload | null;
      result: Awaited<ReturnType<typeof runStreamText>>;
    };

/**
 * One turn of a conversation, in the main chat or in a practice session.
 *
 * The two differ in what the assistant is told and may do (`planMainTurn`,
 * `planSessionTurn`). Everything that protects the person or the bill is here
 * and applies to both.
 */
export async function executeChatTurn({
  userId,
  threadId,
  message,
  answersOpening = false,
  retry = false,
  defer,
  turnId = randomUUID(),
  feature = "chat",
}: ExecuteChatTurnArgs): Promise<ExecuteChatTurnResult> {
  const [profileId, thread, session] = await Promise.all([
    resolveProfileId(userId),
    threadId
      ? prisma.chatThread.findUnique({
          where: { id: threadId },
          include: { messages: { orderBy: { createdAt: "desc" }, take: HISTORY_MESSAGES } },
        })
      : null,
    threadId ? getPracticeSessionByThread(userId, threadId) : null,
  ]);
  if (threadId && thread?.profileId !== profileId) return { type: "not_found" };
  if (session?.status === "completed") return { type: "session_closed" };

  const history: StoredMessage[] = thread ? thread.messages.toReversed() : [];
  const isUserTurn = message.role === "user";
  // The turn is added to the prompt separately, so a stored copy comes out.
  const unanswered = retry && isUserTurn && history.at(-1)?.id === message.id;
  if (unanswered) history.pop();
  const text = isUserTurn ? textFromUiMessage(message) : "";
  const returnPath = session ? `/sessions/${session.id}` : "/you";

  const entitlements = await getEntitlements(userId);
  if (!entitlements.canUseLlm) {
    return endOnUsageLimit({
      profileId,
      threadId: thread?.id ?? null,
      periodEnd: entitlements.periodEnd,
      returnPath,
      alreadyShown: isUsageLimitTurn(history.at(-1)),
    });
  }

  const activeThreadId = thread?.id ?? (await createMainThread(profileId, text));

  if (isUserTurn && !unanswered) {
    if (answersOpening && !session) {
      try {
        const opening = await recordOpening(userId, activeThreadId, message.id);
        if (opening) history.push(opening);
      } catch (err) {
        console.error("[chat] failed to store the opening being answered", err);
      }
    }

    // Before the model call, so a stream that dies never takes the person's
    // own words with it. Keyed on the browser's id, so a double tap, a second
    // tab or a retried request lands here instead of being answered twice.
    const appended = await appendUserTurn(userId, {
      threadId: activeThreadId,
      id: message.id,
      parts: message.parts as unknown as Prisma.InputJsonValue,
      topicShift: !thread && !answersOpening,
    });
    if (appended && !appended.created) return { type: "duplicate", threadId: activeThreadId };
    if (!appended) {
      console.error("[chat] user turn not persisted — unusable client message id");
    }
  }

  const crisis = isUserTurn && detectCrisisSignalAcrossRecentTurns(recentUserTexts(history, text));

  const ctx: TurnContext = {
    userId,
    profileId,
    threadId: activeThreadId,
    turnId,
    message,
    text,
    history,
    crisis,
    defer,
  };
  const plan = session
    ? await planSessionTurn({ ...ctx, session })
    : await planMainTurn({ ...ctx, startsTopic: !thread || answersOpening });

  // Written once the response is done, by which time `onFinish` has settled
  // whether the model followed the directive.
  const crisisCompliance = { failed: false };
  if (crisis) {
    defer(async () => {
      try {
        await prisma.crisisSignalEvent.create({
          data: { profileId, turnId, complianceFailed: crisisCompliance.failed },
        });
      } catch (err) {
        console.error("[chat] failed to log crisis signal event", err);
      }
    });
  }

  const { messages, estimatedTokens, recap } = await buildModelHistory(ctx, plan.tools);
  const system = [
    ...plan.background,
    ...(recap ? [buildCompactedHistoryPrompt(recap)] : []),
    ...(crisis ? [CRISIS_SYSTEM_DIRECTIVE] : []),
    ...plan.directives,
  ].join("\n\n");

  try {
    const result = await runStreamText({
      userId,
      profileId,
      feature,
      system,
      messages: await convertToModelMessages(messages),
      tools: plan.tools,
      stopWhen: [stepCountIs(MAX_STEPS), withinDeadline(STEP_DEADLINE_MS), ...plan.stopWhen],
      estimatedInputTokens: estimatedTokens + estimateTokens({ role: "system", parts: [system] }),
      expectedSteps: EXPECTED_STEPS,
      turnId,
      defer,
      // The live half of the crisis backstop: adds the hotlines before the
      // stream ends if the reply left them out.
      experimentalTransform: crisis ? createCrisisComplianceTransform() : undefined,
      onFinish: async (event) => {
        const parts = buildAssistantParts(
          event.content as readonly { type: string; [key: string]: unknown }[],
        );
        if (crisis) {
          crisisCompliance.failed = ensureCrisisResources(parts);
          if (crisisCompliance.failed) {
            console.error(`[chat] crisis directive not followed — hotlines added for turn ${turnId}`);
          }
        }
        const offer = offerPart(plan.offerCard, turnId);
        if (offer) parts.push(offer);

        defer(() => storeReply(activeThreadId, parts));
        if (!session) defer(() => refreshFormulationIfStale({ userId }));
      },
    });

    return {
      type: "success",
      threadId: activeThreadId,
      topicShiftVerdict: plan.topicShiftVerdict,
      offerCard: plan.offerCard,
      result,
    };
  } catch (err) {
    // The balance was positive a moment ago, so another request spent the last
    // of it in between. Credits are reserved before the provider is called:
    // nothing has streamed, and this can still end as cleanly as the check above.
    if (!(err instanceof UsageLimitError)) throw err;
    return endOnUsageLimit({
      profileId,
      threadId: activeThreadId,
      periodEnd: entitlements.periodEnd,
      returnPath,
    });
  }
}

async function createMainThread(profileId: string, firstMessage: string): Promise<string> {
  const title = truncateThreadTitle(firstMessage) || null;
  const thread = await prisma.chatThread.create({
    data: { profileId, title },
    select: { id: true },
  });
  await prisma.$transaction([
    prisma.chatThread.update({
      where: { id: thread.id },
      data: title ? { slug: buildSessionSlug(title, thread.id) } : {},
    }),
    prisma.profile.updateMany({
      where: { id: profileId, mainThreadId: null },
      data: { mainThreadId: thread.id },
    }),
  ]);
  return thread.id;
}

function recentUserTexts(history: TurnContext["history"], text: string): string[] {
  return [
    ...history
      .filter((m) => m.role === "user")
      .slice(-(CRISIS_WINDOW_USER_TURNS - 1))
      .map((m) => textFromMessageParts(m.parts)),
    text,
  ];
}

/** Providers want a conversation to open with the user. A session opens with
 * the assistant, so its first turn gets this in front. Never stored or shown. */
const LEADING_USER_MESSAGE: UIMessage = {
  id: "leading-user-message",
  role: "user",
  parts: [{ type: "text", text: "I'm ready to begin." }],
};

async function buildModelHistory(
  { userId, threadId, history, message }: TurnContext,
  tools: ToolSet,
): Promise<{ messages: UIMessage[]; estimatedTokens: number; recap: string | null }> {
  const validation = await safeValidateUIMessages<UIMessage>({
    messages: [...history.map(({ id, role, parts }) => ({ id, role, parts })), message],
    tools: tools as unknown as { [name: string]: Tool<unknown, unknown> | undefined },
  });
  if (!validation.success) {
    console.error("[chat] stored history failed validation, starting this turn fresh", validation.error);
  }

  const budgeted = trimMessagesToBudget(
    validation.success ? validation.data : [message],
    MAX_HISTORY_INPUT_TOKENS,
  );

  // Only when something was dropped. With the whole thread in view, a recap
  // would claim there is an earlier conversation the model can't see.
  let recap: string | null = null;
  if (budgeted.droppedCount > 0) {
    try {
      recap = (await getThreadCompaction(userId, threadId))?.summary ?? null;
    } catch (err) {
      console.error("[chat] failed to load thread compaction", err);
    }
  }

  const opensWithAssistant = budgeted.messages[0]?.role === "assistant";
  return {
    messages: opensWithAssistant ? [LEADING_USER_MESSAGE, ...budgeted.messages] : budgeted.messages,
    estimatedTokens: budgeted.estimatedTokens,
    recap,
  };
}

/** The offer as a message part: what the route streams and what is stored are
 * the same thing, so it looks the same live and after a reload. */
export function offerPart(card: OfferCardPayload | null, turnId: string) {
  if (!card) return null;
  return { type: "data-offer" as const, id: card.offerId ?? `offer-${turnId}`, data: card };
}

async function storeReply(threadId: string, parts: Record<string, unknown>[]): Promise<void> {
  try {
    await prisma.$transaction([
      prisma.chatMessage.create({
        data: { threadId, role: "assistant", parts: parts as unknown as Prisma.InputJsonValue },
      }),
      prisma.chatThread.update({ where: { id: threadId }, data: { updatedAt: new Date() } }),
    ]);
  } catch (err) {
    console.error("[chat] failed to persist the assistant reply", err);
  }
}
