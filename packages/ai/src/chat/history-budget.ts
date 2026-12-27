/**
 * Keeps a thread's history inside a token budget before it reaches the model.
 *
 * The chat route used to send every message a thread had ever accumulated:
 * the whole `ChatMessage` table for that thread, `parts` JSON and all, on
 * every turn, re-sent once per tool-loop step. Nothing capped it. A long-lived
 * main thread therefore got slower and dearer every time it was used, and the
 * only thing that ever cut it back was `safeValidateUIMessages` failing and
 * dropping the history *entirely*.
 *
 * This is the cap. Both halves of it are pure, so both are testable without a
 * database or a model: `estimateTokens` scores a message, `trimMessagesToBudget`
 * drops from the front until the total fits.
 */

/** Rough characters-per-token for English prose plus JSON punctuation.
 *
 * There is no honest way to count exactly here: the provider serves whatever
 * model an admin has pointed the `chat` feature at, and each family tokenizes
 * differently. What this needs to be is *conservative and cheap* — it decides
 * how much history to keep, and being a little pessimistic costs a few dropped
 * turns while being optimistic costs real money. Four is the usual rule of
 * thumb for English and runs slightly pessimistic on JSON, which is the shape
 * most of these parts are. */
const CHARS_PER_TOKEN = 4;

/** Per-message floor, covering the role marker and message framing the
 * provider adds around content we can see. A thread of one-word replies is
 * mostly framing, so counting only the text would badly underestimate it. */
const PER_MESSAGE_OVERHEAD_TOKENS = 4;

/**
 * Estimated token cost of one UI message, framing included.
 *
 * Scores the whole `parts` array via its JSON, not just the text parts: a
 * tool call's input and a tool result's output are exactly the parts that make
 * a turn expensive, and they reach the model the same as prose does.
 */
export function estimateTokens(message: { role: string; parts: unknown }): number {
  let serialized: string;
  try {
    serialized = JSON.stringify(message.parts) ?? "";
  } catch {
    // A `parts` value that won't serialize can't be sent to a model either;
    // score it as empty and let the caller's own validation reject it.
    serialized = "";
  }
  return PER_MESSAGE_OVERHEAD_TOKENS + Math.ceil(serialized.length / CHARS_PER_TOKEN);
}

export type TrimResult<T> = {
  /** The messages to send, oldest first. */
  messages: T[];
  /** How many were dropped off the front. Non-zero means the model is seeing
   * a partial thread, which is what the compaction brief exists to cover. */
  droppedCount: number;
  /** Estimated input tokens for `messages`. The credit reservation prices off
   * this, so it's returned rather than recomputed by the caller. */
  estimatedTokens: number;
};

/**
 * Drops whole turns off the front of `messages` until the estimate fits
 * `maxTokens`.
 *
 * Two rules, both load-bearing:
 *
 * **The newest messages always win.** Recent context is what the reply is
 * actually about; older context is what the compaction summary is for.
 *
 * **A tool call and its result are never separated.** `convertToModelMessages`
 * rejects an assistant message holding a `tool-*` part in `output-available`
 * state whose originating call it can't see, so a cut landing between them
 * would fail the turn outright rather than merely shortening it. Since a call
 * and its result live in the same assistant message here (see
 * `buildAssistantParts`), keeping messages whole is enough — but a cut is
 * still walked back past any leading orphan, because a *user* message whose
 * preceding assistant turn was dropped is fine while the reverse is not.
 *
 * Always returns at least the newest message, even when that one message is
 * itself over budget: refusing to send anything would fail the turn, and a
 * single over-long message is the model provider's error to give, not ours.
 */
export function trimMessagesToBudget<T extends { role: string; parts: unknown }>(
  messages: readonly T[],
  maxTokens: number,
): TrimResult<T> {
  if (messages.length === 0) {
    return { messages: [], droppedCount: 0, estimatedTokens: 0 };
  }

  const costs = messages.map(estimateTokens);
  const total = costs.reduce((sum, cost) => sum + cost, 0);
  if (total <= maxTokens) {
    return { messages: [...messages], droppedCount: 0, estimatedTokens: total };
  }

  // Walk back from the newest message, keeping what fits. `start` ends up as
  // the index of the oldest message we're keeping.
  let kept = 0;
  let start = messages.length;
  for (let i = messages.length - 1; i >= 0; i--) {
    const next = kept + costs[i]!;
    if (next > maxTokens && start < messages.length) break;
    kept = next;
    start = i;
  }

  // Never open on an assistant turn: it may carry tool results whose calls
  // the model can no longer see, and it reads as a reply to nothing either
  // way. Drop forward to the next user message when there is one.
  while (start < messages.length - 1 && messages[start]!.role === "assistant") {
    kept -= costs[start]!;
    start++;
  }

  return {
    messages: messages.slice(start),
    droppedCount: start,
    estimatedTokens: kept,
  };
}
