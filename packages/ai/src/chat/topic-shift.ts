import "server-only";
import { z } from "zod";
import { buildTranscript, type TranscriptMessage } from "../summaries";
import { runGenerateObject, type Defer } from "../run-llm";

/** Gap since a main thread's last message big enough that a returning
 * visitor's next message is worth checking for a topic shift (colocated
 * with the thing it gates — see execute.ts's hard/soft signal wiring).
 * Arithmetic-only, no LLM call on its own — this just decides whether the
 * one classification call below is worth making. */
export const TOPIC_SHIFT_GAP_MS = 8 * 60 * 60 * 1000;

const TopicShiftSchema = z.object({
  topicShift: z
    .boolean()
    .describe(
      "True only if the newest message clearly starts a different subject " +
        "than the conversation so far. False for a continuation, a follow-up " +
        "question, or a brief tangent — even after a pause.",
    ),
});

const SYSTEM_PROMPT =
  "You detect whether the newest message in an ongoing conversation between " +
  "a user and a self-guided therapy-technique app opens a new topic, " +
  "compared to what was being discussed just before it. Be conservative: " +
  "only true when the subject has genuinely changed, never for a plain " +
  "continuation, a follow-up, or a return to something raised earlier in " +
  "the same window.";

function buildPrompt(priorTranscript: string, newestTranscript: string): string {
  return [
    "Conversation so far (the current topic window):",
    priorTranscript || "(nothing said yet in this window)",
    "",
    "Newest message:",
    newestTranscript,
    "",
    "Does the newest message start a NEW topic, distinct from the " +
      "conversation so far? Answer false if it continues, follows up on, " +
      "or returns to the same subject. Answer true only when the subject " +
      "has clearly changed.",
  ].join("\n");
}

/**
 * The one LLM call behind the main thread's soft topic-shift signal
 * (execute.ts) — only ever invoked after a cheap heuristic gate (the 8h gap,
 * or a return from an incomplete session) has already fired, never on every
 * turn. `windowMessages` is everything since the current topic's last known
 * boundary (see `getCurrentTopicBoundary`, packages/db/src/queries/
 * sessions.ts); `newMessage` is this turn's own incoming message. Fails
 * closed on the caller's side — this only ever throws, it never itself
 * swallows an error into `false`.
 */
export async function classifyTopicShift(opts: {
  userId: string;
  windowMessages: TranscriptMessage[];
  newMessage: TranscriptMessage;
  defer?: Defer;
}): Promise<boolean> {
  const newestTranscript = buildTranscript([opts.newMessage]);
  if (!newestTranscript) return false;

  const priorTranscript = buildTranscript(opts.windowMessages);

  const { topicShift } = await runGenerateObject({
    userId: opts.userId,
    feature: "topic_shift",
    schema: TopicShiftSchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt(priorTranscript, newestTranscript),
    defer: opts.defer,
  });
  return topicShift;
}
