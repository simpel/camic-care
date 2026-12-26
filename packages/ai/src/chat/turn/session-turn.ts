import "server-only";
import { hasToolCall } from "ai";
import { getIntakeState, getTechniqueScript } from "@repo/db/queries";
import { buildSessionPrompt } from "../session-prompt";
import { SESSION_TURN_ENDING_TOOLS, buildSessionTools } from "../session-tools";
import { buildClientContextPrompt, buildSessionContextPrompt } from "../system-prompt";
import { clientContextFrom } from "./client-context";
import type { SessionTurnContext, TurnPlan } from "./context";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Plans a turn inside a practice session: the technique's script, who this is,
 * and what led here. No offers, no topics and no intake; those belong to the
 * main chat.
 */
export async function planSessionTurn({
  userId,
  session,
}: SessionTurnContext): Promise<TurnPlan> {
  const [script, intake] = await Promise.all([
    session.techniqueId ? getTechniqueScript(session.techniqueId) : null,
    getIntakeState(userId),
  ]);
  if (!script) {
    throw new Error(`[session] ${session.id} has no technique to run`);
  }
  const clientContext = clientContextFrom(intake);

  return {
    background: [
      buildSessionPrompt(script),
      ...(clientContext ? [buildClientContextPrompt(clientContext)] : []),
      ...(session.contextBrief
        ? [
            buildSessionContextPrompt({
              brief: session.contextBrief,
              origin: session.origin,
              ageDays: topicAgeInDays(session),
            }),
          ]
        : []),
    ],
    directives: [],
    tools: buildSessionTools({
      userId,
      sessionId: session.id,
      exerciseSlugs: script.exercises.map((e) => e.slug),
    }),
    stopWhen: [hasToolCall(...SESSION_TURN_ENDING_TOOLS)],
    offerCard: null,
    topicShiftVerdict: { proposed: false },
  };
}

/** Measured from when the session began, not from now: the brief describes
 * what led up to that moment, and coming back later doesn't age it. */
function topicAgeInDays(session: SessionTurnContext["session"]): number | null {
  if (!session.contextBriefTopicAt) return null;
  const elapsed = session.startedAt.getTime() - session.contextBriefTopicAt.getTime();
  return Math.max(0, Math.floor(elapsed / DAY_MS));
}
