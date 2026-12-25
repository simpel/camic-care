import type { StreamTextTransform, TextStreamPart, ToolSet } from "ai";
import { verifyCrisisReply } from "./crisis-compliance";

/**
 * Fixed id for the synthetic text part this transform injects. Never
 * collides with a model-generated text id in practice (those are
 * provider-issued opaque strings), and only one crisis-compliance fallback
 * is ever injected per turn.
 */
const FALLBACK_TEXT_ID = "crisis-compliance-fallback";

/**
 * Live, stream-level half of the crisis-compliance check (see
 * ./crisis-compliance.ts for the pure verification logic and the design
 * rationale). Wired in via `runStreamText`'s `experimentalTransform` option
 * (see run-llm.ts), which is the AI SDK's sanctioned extension point for
 * reshaping a `streamText` call's output stream *before* it reaches the
 * caller's `onFinish`/content aggregation or the HTTP response the browser
 * reads — i.e., before any of it has actually reached the user.
 *
 * This is the part of the fix that matters for the live turn, not just a
 * later page reload: `onFinish` alone is too late, because by the time it
 * runs, the chunks that make up the reply — including the one that marks the
 * stream as finished — have already been handed to the browser's stream.
 * Only something running upstream of that handoff, like this transform, can
 * still add to what the user receives on the turn where it was needed.
 *
 * Behavior: passes every chunk through unchanged (a compliant reply streams
 * exactly as the model produced it, with zero added latency or overhead).
 * Only when the stream's overall `finish` chunk arrives does it check the
 * accumulated text-delta content against {@link verifyCrisisReply}; if the
 * model didn't surface the expected resources, it injects one extra
 * text-start/text-delta/text-end sequence carrying the deterministic
 * fallback block, immediately before the `finish` chunk. The model's own
 * output is never edited or dropped — only added to.
 *
 * Scope note: this only ever fires on a turn where the caller already
 * decided to attach it (the chat route only does so when
 * `detectCrisisSignal` fired) — this module has no opinion on when it
 * applies, only on what "compliant" means once it's asked to check.
 */
export function createCrisisComplianceTransform<TOOLS extends ToolSet>(): StreamTextTransform<TOOLS> {
  return () => {
    let accumulatedText = "";
    let injected = false;

    return new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(chunk, controller) {
        if (chunk.type === "text-delta") {
          accumulatedText += chunk.text;
        }

        // `finish` is the once-per-call overall completion event (as
        // opposed to `finish-step`, emitted once per tool-loop step) — the
        // right, and only, place to check the turn's full reply text.
        if (chunk.type === "finish" && !injected) {
          injected = true;
          const reply = accumulatedText.trim();
          const { compliant, text } = verifyCrisisReply(reply);
          if (!compliant) {
            const appended = text.slice(reply.length);
            controller.enqueue({ type: "text-start", id: FALLBACK_TEXT_ID } as TextStreamPart<TOOLS>);
            controller.enqueue({
              type: "text-delta",
              id: FALLBACK_TEXT_ID,
              text: appended,
            } as TextStreamPart<TOOLS>);
            controller.enqueue({ type: "text-end", id: FALLBACK_TEXT_ID } as TextStreamPart<TOOLS>);
          }
        }

        controller.enqueue(chunk);
      },
    });
  };
}
