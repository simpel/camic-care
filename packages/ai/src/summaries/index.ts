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
import { replyToPlainText } from "../chat/openui";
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

/**
 * Pulls the plain text out of a stored message's `parts` JSON, ignoring
 * tool-call/tool-result entries. A main-chat reply is stored as the small UI
 * program it was written in; its words are read out of it here, so nothing
 * downstream ever sees the program.
 *
 * The one copy of this in the package, exported because three callers had
 * grown their own — and two of them had named theirs `textFromParts` while
 * taking *opposite* arguments (one a whole message, one its `parts`), which
 * is exactly the ambiguity that made a caller pass the wrong thing and
 * silently get "" back. The name says what it takes.
 */
export function textFromMessageParts(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  return parts
    .filter(
      (part): part is { type: "text"; text: string } =>
        typeof part === "object" &&
        part !== null &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
    )
    .map((part) => replyToPlainText(part.text))
    .join("\n\n");
}

/** Renders a transcript as redacted "User:" / "Assistant:" lines, dropping
 * turns that carry no text (e.g. a bare tool call). Returns "" when there's
 * nothing summarizable. */
export function buildTranscript(messages: TranscriptMessage[]): string {
  return messages
    .map((m) => {
      const text = textFromMessageParts(m.parts).trim();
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

/** Recap of a thread's older history, for `ThreadCompaction`. Unlike
 * `ThreadSummary` there's no title: nothing shows this to the user, it goes
 * back into a prompt. */
const ThreadCompactionSchema = z.object({
  summary: z
    .string()
    .min(1)
    .describe(
      "A running account of the conversation so far, third person, past " +
        "tense — what the user has talked about, what they're working on, " +
        "and anything they've said that later turns should still know",
    ),
});

const COMPACTION_SYSTEM_PROMPT =
  "You maintain a running account of a long therapy-adjacent conversation, " +
  "so the assistant can still remember its earlier parts once they've " +
  "scrolled out of the live context window. Write about the person only as " +
  "\"the user\". Be faithful and non-clinical: record what was discussed, " +
  "don't diagnose or advise. Keep concrete details a later turn would need " +
  "— what they're working on, what they've tried, what mattered to them — " +
  "and drop small talk and pleasantries. This is notes for the assistant, " +
  "not a message to the user.";

function buildCompactionPrompt(transcript: string, previousSummary: string | null): string {
  if (previousSummary) {
    return (
      "Below is your existing account of this conversation, followed by the " +
      "part of it that has happened since. Fold the new material into the " +
      "account and return the whole thing, not just the addition — it " +
      "replaces what you had.\n\n" +
      "Keep it to a few paragraphs at most: it grows every time this runs, " +
      "so older material has to get shorter as it recedes rather than the " +
      "whole thing getting longer.\n\n" +
      `Existing account:\n${previousSummary}\n\n` +
      `New conversation since then:\n${transcript}`
    );
  }
  return (
    "Write a running account of the conversation below — what the user has " +
    "talked about and anything a later turn should still know. A few " +
    "paragraphs at most.\n\n" +
    `Conversation:\n${transcript}`
  );
}

/**
 * Folds a stretch of a thread's history into its rolling recap, extending the
 * previous one rather than starting over.
 *
 * Returns null when there's nothing summarizable (a run of bare tool calls),
 * so the caller can leave the watermark where it is instead of storing an
 * empty recap.
 *
 * Shares the `summary` feature's model and budget deliberately: it's the same
 * kind of work at the same scale, and a distinct `Feature` would mean another
 * preset for an admin to assign with nothing different to say about it.
 */
export async function generateThreadCompaction(opts: {
  userId: string;
  messages: TranscriptMessage[];
  previousSummary: string | null;
  defer?: Defer;
}): Promise<string | null> {
  const transcript = buildTranscript(opts.messages);
  if (!transcript) return null;

  const { summary } = await runGenerateObject({
    userId: opts.userId,
    feature: "summary",
    schema: ThreadCompactionSchema,
    system: COMPACTION_SYSTEM_PROMPT,
    prompt: buildCompactionPrompt(transcript, opts.previousSummary),
    defer: opts.defer,
  });
  return summary;
}
