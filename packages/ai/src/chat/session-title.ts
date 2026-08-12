import "server-only";
import { z } from "zod";
import { buildTranscript, type TranscriptMessage } from "../summaries";
import { runGenerateObject, type Defer } from "../run-llm";

const SessionTitleSchema = z.object({
  title: z
    .string()
    .min(1)
    .max(120)
    .describe(
      "Short label for this practice session, under ~8 words, naming what " +
        "it's actually about — not the technique's name or the kind of " +
        "thing it is",
    ),
});

const SYSTEM_PROMPT =
  "You name an in-progress self-guided therapy-technique session so it can " +
  "be told apart from the user's other sessions in a list. Be faithful and " +
  "non-clinical: name the subject, don't diagnose or advise.";

function buildPrompt(transcript: string): string {
  return (
    "Here is the start of a conversation between a user and a self-guided " +
    "therapy-technique app. Return a short `title` naming what the user's " +
    "session is actually about.\n\n" +
    "The title names the subject the way the user would say it (\"Pre-meeting " +
    "nerves\", \"Trouble sleeping after work\") — never the technique's own " +
    "name or the format of the conversation itself (\"Breathing Session\", " +
    "\"Practice Session\", \"Grounding Exercise\").\n\n" +
    "Conversation so far:\n" +
    transcript
  );
}

/**
 * Names a technique session from its own transcript, once it has enough
 * content to name itself — replaces the generic "{technique} session"
 * placeholder title set at creation. Returns null when there's nothing
 * summarizable yet (e.g. only tool calls so far), so the caller can leave
 * the placeholder in place and let a later turn try again.
 */
export async function generateSessionTitle(opts: {
  userId: string;
  messages: TranscriptMessage[];
  defer?: Defer;
}): Promise<string | null> {
  const transcript = buildTranscript(opts.messages);
  if (!transcript) return null;

  const { title } = await runGenerateObject({
    userId: opts.userId,
    feature: "session_title",
    schema: SessionTitleSchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt(transcript),
    defer: opts.defer,
  });
  return title;
}
