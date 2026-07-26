// In-app chat summarization (@repo/ai/summaries).
//
// Distills one ChatThread transcript into a short title + few-sentence
// recap, so every in-app conversation enters the same shared memory pool
// the assistant recalls from — not only the ones where the model happened
// to call save_conversation_summary.
//
// Privacy: this is the boundary that *produces* summaries. The transcript
// is redacted (emails/phones stripped) and the user is addressed only as
// "the user" before it reaches the model; downstream recall and insights
// only ever read the resulting summary, never the raw transcript — the
// invariant the rest of the pipeline depends on.
import { z } from "zod";
import { redactPii } from "../redact";
import { runGenerateObject, type Defer } from "../run-llm";

/** A single stored chat turn: its role and its persisted UIMessage parts. */
export type TranscriptMessage = { role: string; parts: unknown };

export type ThreadSummary = { title: string; summary: string };

const ThreadSummarySchema = z.object({
  title: z
    .string()
    .min(1)
    .max(120)
    .describe(
      "Short label for the conversation, under ~8 words, naming what it was " +
        "about — not the kind of thing it is",
    ),
  summary: z
    .string()
    .min(1)
    .describe(
      "A few sentences, third person, past tense, capturing what was " +
        "discussed and where the user's thinking ended up",
    ),
});

/** Pulls the plain text out of a stored message's `parts` JSON, ignoring
 * tool-call/tool-result entries — mirrors the chat route's textFromParts. */
function textFromParts(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  return parts
    .filter(
      (part): part is { type: "text"; text: string } =>
        typeof part === "object" &&
        part !== null &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
    )
    .map((part) => part.text)
    .join("");
}

/** Renders a transcript as redacted "User:" / "Assistant:" lines, dropping
 * turns that carry no text (e.g. a bare tool call). Returns "" when there's
 * nothing summarizable. */
export function buildTranscript(messages: TranscriptMessage[]): string {
  return messages
    .map((m) => {
      const text = textFromParts(m.parts).trim();
      if (!text) return null;
      const speaker = m.role === "user" ? "User" : "Assistant";
      return `${speaker}: ${redactPii(text)}`;
    })
    .filter((line): line is string => line !== null)
    .join("\n");
}

const SYSTEM_PROMPT =
  "You summarize a completed therapy-adjacent chat conversation so it can " +
  "be recalled later. Write about the person only as \"the user\". Be " +
  "faithful and non-clinical: reflect what was discussed, don't diagnose " +
  "or advise. Keep the summary to a few sentences.";

function buildPrompt(transcript: string): string {
  return (
    "Summarize the following conversation between the user and the " +
    "assistant. Return a short `title` and a few-sentence `summary` " +
    "(third person, past tense) capturing what was discussed and where " +
    "the user's thinking ended up.\n\n" +
    // The title is read back to the user verbatim ("Last time we talked
    // about ___." — see chat/opening.ts), so a generic label for the
    // artifact instead of the topic makes the greeting sound like it
    // remembers nothing.
    "The title names the subject the way the user would say it (\"Travelling " +
    "home tomorrow\", \"A tense week at work\") — never the format of the " +
    "conversation itself (\"Chat Session\", \"Mood Check-In Summary\", " +
    "\"Reflection\").\n\n" +
    "Conversation:\n" +
    transcript
  );
}

/**
 * Generate a title + summary for one in-app chat thread. Returns null when
 * the transcript has no summarizable text (nothing was said), so callers
 * can skip the model call and leave the thread un-summarized rather than
 * store an empty recap.
 */
export async function generateThreadSummary(opts: {
  userId: string;
  messages: TranscriptMessage[];
  defer?: Defer;
}): Promise<ThreadSummary | null> {
  const transcript = buildTranscript(opts.messages);
  if (!transcript) return null;

  return runGenerateObject({
    userId: opts.userId,
    feature: "summary",
    schema: ThreadSummarySchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt(transcript),
    defer: opts.defer,
  });
}
