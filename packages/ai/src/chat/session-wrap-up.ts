import "server-only";
import { z } from "zod";
import { completePracticeSession, getPracticeSession, listThreadMessagesPage } from "@repo/db/queries";
import { UsageLimitError } from "@repo/billing";
import { runGenerateObject, type Defer } from "../run-llm";
import { buildTranscript } from "../summaries";
import { MAX_OUTCOME_SUMMARY_LENGTH } from "./session-tools";

const WrapUpSchema = z.object({
  summary: z.string().min(1).max(MAX_OUTCOME_SUMMARY_LENGTH),
});

const SYSTEM_PROMPT =
  "Someone just ended a guided practice session before it had a summary. Write " +
  "one for them to read back: two or three plain sentences, in the second " +
  "person, on what they worked on and where they got to. Only what is in the " +
  "transcript. If they stopped early, say how far they got, without judging it. " +
  "No diagnosis, no advice, no praise.";

/** How much of a session to read. Longer than any real one. */
const TRANSCRIPT_MESSAGES = 50;

/**
 * Writes the summary for a session the person ended themselves, after the
 * response. Does nothing when there already is one, or when they never said
 * anything. Best-effort: a session without a summary is still a finished one.
 */
export async function generateSessionWrapUp(
  userId: string,
  sessionId: string,
  defer?: Defer,
): Promise<void> {
  try {
    const session = await getPracticeSession(userId, sessionId);
    if (!session?.threadId || session.outcomeSummary) return;

    const { messages } = await listThreadMessagesPage(userId, {
      threadId: session.threadId,
      limit: TRANSCRIPT_MESSAGES,
    });
    if (!messages.some((m) => m.role === "user")) return;

    const { summary } = await runGenerateObject({
      userId,
      feature: "summary",
      schema: WrapUpSchema,
      system: SYSTEM_PROMPT,
      prompt: `Technique: ${session.technique?.name ?? "a guided practice"}\n\n${buildTranscript(messages)}`,
      defer,
    });
    await completePracticeSession(userId, sessionId, summary);
  } catch (err) {
    if (!(err instanceof UsageLimitError)) {
      console.error("[session] failed to write a wrap-up", err);
    }
  }
}
