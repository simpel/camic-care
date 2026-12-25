import "server-only";
import { getCurrentTopicBoundary, getIntakeState } from "@repo/db/queries";
import { getDecisionConfigCached } from "../../decision-config-cache";
import { logFailOpenLlmError } from "../../run-llm";
import {
  buildClientContextPrompt,
  buildIntakeSystemPrompt,
  buildMainChatPrompt,
  buildOfferFramingDirective,
  buildTopicShiftMarkerPrompt,
} from "../system-prompt";
import { buildChatTools } from "../tools";
import { classifyTopicShift } from "../topic-shift";
import { clientContextFrom } from "./client-context";
import type { MainTurnContext, TopicShiftVerdict, TurnPlan } from "./context";
import { runDecisionStage } from "./decide-stage";

/**
 * Plans a turn in the main chat: the topic it belongs to, whether to put an
 * offer on screen, and the prompt and tools to answer with.
 */
export async function planMainTurn(ctx: MainTurnContext): Promise<TurnPlan> {
  const { userId, profileId, threadId, turnId, message, history, defer } = ctx;
  const isUserTurn = message.role === "user";

  const [intake, config, boundary] = await Promise.all([
    getIntakeState(userId),
    getDecisionConfigCached(),
    ctx.startsTopic
      ? null
      : getCurrentTopicBoundary(threadId).catch((err: unknown) => {
          console.error("[chat] failed to load current topic boundary", err);
          return null;
        }),
  ]);
  const intakeOpen = intake.status !== "complete";

  // One window, computed once: the classifier and the decision have to agree on
  // how long this topic has been running.
  const window = ctx.startsTopic
    ? []
    : boundary
      ? history.filter((m) => m.createdAt >= boundary.createdAt)
      : history;
  const windowMessages = window.map(({ role, parts }) => ({ role, parts }));

  // Not awaited, and caught here because nothing else will be there to.
  const topicShiftVerdict: TopicShiftVerdict = { proposed: false };
  if (isUserTurn && !ctx.startsTopic) {
    void classifyTopicShift({
      userId,
      profileId,
      turnId,
      windowMessages,
      newMessage: { role: message.role, parts: message.parts },
      defer,
    })
      .then((proposed) => {
        topicShiftVerdict.proposed = proposed;
      })
      .catch((err: unknown) => {
        logFailOpenLlmError("[chat] topic-shift classification failed", err);
      });
  }

  // Records itself whatever the answer, including "this turn wasn't eligible":
  // those rows are the comparison group.
  const decision = await runDecisionStage({
    userId,
    profileId,
    threadId,
    turnId,
    turnText: ctx.text,
    windowMessages: [...windowMessages, { role: message.role, parts: message.parts }],
    isUserTurn,
    crisisSignal: ctx.crisis,
    canUseLlm: true,
    intakeOpen,
    turnsInTopic: window.length,
    topicBoundaryAt: boundary?.createdAt ?? null,
    defer,
  });

  const clientContext = clientContextFrom(intake);

  return {
    background: [
      buildMainChatPrompt({ crisis: ctx.crisis }),
      ...(clientContext ? [buildClientContextPrompt(clientContext)] : []),
      ...(intakeOpen
        ? [
            buildIntakeSystemPrompt({
              covered: intake.notes.map((note) => note.topic),
              name: intake.name,
            }),
          ]
        : []),
    ],
    directives: [
      ...(ctx.startsTopic ? [buildTopicShiftMarkerPrompt()] : []),
      ...(decision.card ? [buildOfferFramingDirective(decision.card.technique.name)] : []),
    ],
    tools: buildChatTools({
      userId,
      intakeOpen,
      searchPolicy: {
        minMatchSimilarity: config.retrieval.minMatchSimilarity,
        maxResults: config.retrieval.maxResults,
        useUnreviewedCues: config.retrieval.useUnreviewedCues,
        proactiveTierFloor: config.policy.proactiveTierFloor,
      },
    }),
    // Tools here only look things up or save, so the reply always comes last
    // and nothing needs to end the turn early.
    stopWhen: [],
    offerCard: decision.card,
    topicShiftVerdict,
  };
}
