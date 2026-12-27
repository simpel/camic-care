import "server-only";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { DAY_MS } from "./stats";

/**
 * One session's worth of free text for the insight pipelines, dated at the
 * granularity the corpus is built at. `createdAt` is only used to bucket
 * and label the entry (never sent as an exact timestamp — see
 * buildCorpusEntry), and `text` is the raw, un-redacted content; redaction
 * happens where the corpus line is assembled.
 */
export type SessionCorpusEntry = {
  createdAt: Date;
  text: string;
};

/** Cap on how much of a single chat transcript we fold into the corpus, so
 * one very long conversation can't dominate the prompt (or its token
 * budget). Generous enough to keep the gist of a normal session. */
const MAX_THREAD_TEXT_CHARS = 2000;

type MessagePart = { type?: unknown; text?: unknown };

/** Pulls the plain-text parts out of a stored ChatMessage's `parts` JSON,
 * ignoring tool-call/status parts which aren't conversational content. */
function textFromParts(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  return (parts as MessagePart[])
    .filter((p) => p?.type === "text" && typeof p.text === "string")
    .map((p) => p.text as string)
    .join(" ")
    .trim();
}

/**
 * The source-agnostic text corpus a user's insights are computed from: their
 * Claude conversations (saved ConversationSummary rows) *and* their in-app
 * chat threads (ChatThread transcripts), so insights reflect everything a
 * paid user talks through, regardless of which surface they used.
 *
 * In-app-saved summaries (source "app") are skipped here — the chat thread
 * they came from is included directly, so counting both would double-weight
 * the same conversation.
 *
 * Threads are folded in as a title + a trimmed transcript of their text
 * parts; a thread with no usable text (e.g. only tool activity) is dropped.
 */
export async function buildSessionCorpus(
  userId: string,
  windowDays: number,
): Promise<SessionCorpusEntry[]> {
  const since = new Date(Date.now() - windowDays * DAY_MS);
  const profileId = await resolveProfileId(userId);

  const [summaries, threads] = await Promise.all([
    prisma.conversationSummary.findMany({
      where: { profileId, source: "claude", createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
      select: { title: true, summary: true, createdAt: true },
    }),
    prisma.chatThread.findMany({
      // Active in the window, by last message — a thread that carried on
      // into the window still counts even if it was opened before it.
      where: { profileId, updatedAt: { gte: since } },
      orderBy: { updatedAt: "asc" },
      select: {
        title: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: "asc" },
          select: { role: true, parts: true },
        },
      },
    }),
  ]);

  const entries: SessionCorpusEntry[] = summaries.map((s) => ({
    createdAt: s.createdAt,
    text: `${s.title}: ${s.summary}`,
  }));

  for (const thread of threads) {
    const transcript = thread.messages
      .map((m) => {
        const text = textFromParts(m.parts);
        if (!text) return null;
        const speaker = m.role === "assistant" ? "Companion" : "User";
        return `${speaker}: ${text}`;
      })
      .filter((line): line is string => line !== null)
      .join("\n")
      .slice(0, MAX_THREAD_TEXT_CHARS);

    if (!transcript) continue;

    const prefix = thread.title ? `${thread.title}\n` : "";
    entries.push({ createdAt: thread.updatedAt, text: `${prefix}${transcript}` });
  }

  entries.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return entries;
}
