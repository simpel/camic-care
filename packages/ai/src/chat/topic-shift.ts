import "server-only";
import { z } from "zod";
import { buildTranscript, type TranscriptMessage } from "../summaries";
import { runGenerateObject, type Defer } from "../run-llm";

/**
 * How much of the current topic window this call actually sends: the last few
 * messages before the incoming one, not the whole window.
 *
 * Since this runs on every main-thread user turn, a prompt that carried the
 * entire window would get steadily more expensive the longer a topic ran —
 * exactly the turns where a shift is most likely, so the cost would peak
 * where the call matters most. Four messages is roughly the last two
 * exchanges, which is all it takes to tell "still on this" from "that's
 * something else"; the question is only ever about the newest message.
 *
 * The trade-off is deliberate: a return to something raised much earlier in a
 * long topic now looks like a change, because the earlier mention is outside
 * what's sent. That's a false positive on a *proposal* the user can decline
 * in one tap, not a boundary written behind their back.
 */
const TOPIC_SHIFT_CONTEXT_MESSAGES = 4;

/** Wall-clock ceiling on the classifier call.
 *
 * This runs while a user waits on their reply, and the verdict is only ever a
 * *proposal* the client raises as a card once the turn has finished streaming
 * — so an answer that arrives late is worth nothing, while a provider that
 * hangs without one costs the user the whole turn. Generous enough that a
 * normal call for 32 output tokens never trips it. */
const TOPIC_SHIFT_TIMEOUT_MS = 4_000;

const TopicShiftSchema = z.object({
  topicShift: z
    .boolean()
    .describe(
      "True only if the newest message clearly starts a different subject " +
        "than the messages just before it. False for a continuation, a " +
        "follow-up question, or a brief tangent — even after a pause.",
    ),
});

const SYSTEM_PROMPT =
  "You detect whether the newest message in an ongoing conversation between " +
  "a user and a self-guided therapy-technique app opens a new topic, " +
  "compared to what was being discussed just before it. You are shown only " +
  "the last few messages, not the whole conversation, so judge against those " +
  "alone and don't assume anything about what came earlier. Be conservative: " +
  "only true when the subject has genuinely changed, never for a plain " +
  "continuation or a follow-up.";

function buildPrompt(priorTranscript: string, newestTranscript: string): string {
  return [
    "The last few messages before this one:",
    priorTranscript || "(nothing said yet in this topic)",
    "",
    "Newest message:",
    newestTranscript,
    "",
    "Does the newest message start a NEW topic, distinct from the messages " +
      "above? Answer false if it continues, follows up on, or returns to the " +
      "same subject. Answer true only when the subject has clearly changed.",
  ].join("\n");
}

/**
 * The one LLM call behind the main thread's topic-shift *proposal*
 * (execute.ts). Runs on every main-thread user turn: a topic now begins only
 * when the user says so, so this has to notice a shift from what was written
 * rather than from how long the pause was. It used to be gated behind an 8h
 * gap, which meant a topic could only ever turn over after a long absence —
 * and then turned over on its own, without asking.
 *
 * A true verdict is a suggestion, not a decision: nothing is flagged until
 * the user confirms the card it raises (see execute.ts's `topicShiftProposed`
 * and apps/web's `NewTopicCard`).
 *
 * `windowMessages` is everything since the current topic's last known
 * boundary (see `getCurrentTopicBoundary`, packages/db/src/queries/
 * sessions.ts); `newMessage` is this turn's own incoming message. Callers
 * pass the whole window and this trims it to
 * `TOPIC_SHIFT_CONTEXT_MESSAGES` itself — the prompt budget lives with the
 * prompt, so a second caller can't quietly reintroduce a window-sized call.
 *
 * Fails closed on the caller's side — this only ever throws, it never itself
 * swallows an error into `false`.
 */
export async function classifyTopicShift(opts: {
  userId: string;
  /** Passed straight to `run-llm` so it doesn't re-resolve a profile the
   * caller already has. */
  profileId?: string;
  /** Correlation id for the chat turn this classifier is running for. */
  turnId?: string;
  windowMessages: TranscriptMessage[];
  newMessage: TranscriptMessage;
  defer?: Defer;
}): Promise<boolean> {
  const newestTranscript = buildTranscript([opts.newMessage]);
  if (!newestTranscript) return false;

  const priorTranscript = buildTranscript(
    opts.windowMessages.slice(-TOPIC_SHIFT_CONTEXT_MESSAGES),
  );

  const { topicShift } = await runGenerateObject({
    userId: opts.userId,
    profileId: opts.profileId,
    turnId: opts.turnId,
    feature: "topic_shift",
    schema: TopicShiftSchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt(priorTranscript, newestTranscript),
    defer: opts.defer,
    timeoutMs: TOPIC_SHIFT_TIMEOUT_MS,
  });
  return topicShift;
}
