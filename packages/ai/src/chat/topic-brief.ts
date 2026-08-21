import "server-only";
import { z } from "zod";
import {
  getMainThreadTopicWindow,
  listCompletedTechniqueSessions,
  listRecentCheckins,
  listGoals,
} from "@repo/db/queries";
import { buildTranscript, textFromMessageParts, type TranscriptMessage } from "../summaries";
import { redactPii, sanitizeInjectedText } from "../redact";
import { runGenerateObject, type Defer } from "../run-llm";

/**
 * A session's context brief (@repo/ai/chat).
 *
 * A session thread carries none of the conversation that opened it and has no
 * tool to ask with (see `tools.ts`'s session confinement — a session gets
 * `present_choices`, the exercise tools, and `session_complete`, nothing
 * else). So a session used to know the technique it was scoped to and the
 * person's intake formulation, and nothing whatsoever about why they were
 * there that day: what they'd been working through, how the week had gone,
 * whether they'd run this exact technique before. The one bridge was the
 * sentence or two of `context` the model wrote onto a technique card, which
 * only exists when the session was started from a live exchange.
 *
 * This composes that missing background once, when the session is created,
 * out of one model call and three cheap reads. `buildSessionContextPrompt`
 * (`system-prompt.ts`) is what frames it for the model.
 *
 * Snapshot, not a live view — see `ChatThread.contextBrief`'s own doc comment
 * in schema.prisma for the three reasons (cache-stable prompt prefix, a
 * resumed session keeping its opening framing, cost paid once per session
 * rather than once per turn).
 *
 * Privacy and injection: the transcript reaching the model goes through
 * `buildTranscript`, which redacts emails/phones and speaks of the person only
 * as "the user", and every date in the composed block is day-granularity.
 *
 * Everything untrusted is then cleaned **at the leaf** — `clean()` on each
 * model-written field, each stored wrap-up, each check-in tag, each goal
 * label, each verbatim turn — and the assembled block is never re-scrubbed.
 * That ordering matters both ways round. What comes back here is stored and
 * re-injected as trusted background above the conversation on every turn of
 * the session, so nothing may reach it unscrubbed; and this block's own
 * structural lines ("They said: …") are exactly the role-delimiter shape
 * `sanitizeInjectedText` deletes, so a pass over the assembly would work only
 * until someone reworded a heading and would then silently eat a whole
 * section. Sanitize the leaves; trust the structure you built yourself.
 */

const SessionContextBriefSchema = z.object({
  workingOn: z
    .string()
    .min(1)
    .describe(
      "One or two sentences on what the user has been working through, in " +
        "their own terms — the situation, not a category for it",
    ),
  tried: z
    .string()
    .nullable()
    .describe(
      "What they've already tried and how it went, if they said. Null if " +
        "they haven't mentioned trying anything.",
    ),
  landing: z
    .string()
    .nullable()
    .describe(
      "One short sentence on how it seems to be sitting with them, in " +
        "non-clinical language — never a diagnosis, a severity judgment, or " +
        "a guess at a cause. Null if the conversation doesn't show it.",
    ),
  wanted: z
    .string()
    .nullable()
    .describe(
      "What they said they wanted out of a practice, if they said. Null if " +
        "they didn't.",
    ),
});

const SYSTEM_PROMPT =
  "You write a short handover note about what one person has been working " +
  "through, so a practice session can pick up where their conversation left " +
  "off instead of asking them to explain it twice. Write about them only as " +
  '"the user" or "they". Be faithful and non-clinical: hold what they said ' +
  "and draw no conclusion they didn't draw themselves — no diagnosis, no " +
  "severity judgment, no guess at a cause. Where they used a particular " +
  "phrase for something, keep their phrase rather than translating it into " +
  "a category. Leave a field null rather than inferring or padding it.";

function buildPrompt(transcript: string): string {
  return [
    "Below is the recent part of a conversation between a user and a " +
      "self-guided therapy-technique app. They are about to start a focused " +
      "practice session, which opens with none of this conversation in it.",
    "",
    "Write the handover note: what they've been working through, what " +
      "they've tried, how it seems to be landing, and what they said they " +
      "wanted from a practice. Only what's actually in the conversation — " +
      "null for anything it doesn't show.",
    "",
    "Conversation:",
    transcript,
  ].join("\n");
}

/** How many turns of the user's own words ride along with the summary.
 *
 * The summary says what the topic is; these say it the way they said it,
 * which is what lets the session reflect their language back instead of
 * paraphrasing it at them. Four is roughly the last two exchanges — enough
 * to carry a phrasing, short enough that the block stays a brief. */
const VERBATIM_TAIL_TURNS = 4;

/** Hard ceiling on the verbatim tail, independent of the turn count: four
 * turns of someone writing at length is not a brief. Cuts the oldest lines
 * first, so the newest phrasing is the part that survives. */
const VERBATIM_TAIL_MAX_CHARS = 1_200;

/** Newest-first cap on the deterministic sections, so a long history doesn't
 * crowd out the part of the brief that's actually about right now. */
const PAST_SESSIONS = 2;
const RECENT_CHECKINS = 5;
const ACTIVE_GOALS = 2;

/**
 * Every untrusted string entering the brief goes through this, at the leaf.
 *
 * `redactPii` because these come out of the database un-redacted (a session
 * wrap-up, a check-in tag, a goal label) or out of a model that read a
 * transcript; `sanitizeInjectedText` because the result is *stored* and then
 * re-injected as trusted background above the conversation on every turn of
 * the session, which is the position a persistent injection wants.
 */
function clean(text: string): string {
  return sanitizeInjectedText(redactPii(text)).trim();
}

/** Day granularity, the only form of a date that reaches a model. */
function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * The verbatim tail, cleaned turn by turn.
 *
 * Deliberately **not** `buildTranscript` + a sanitize pass over the result:
 * `sanitizeInjectedText` drops any line beginning `User:` / `Assistant:`,
 * which is exactly what `buildTranscript` emits, so sanitizing a built
 * transcript deletes the whole thing.
 *
 * So each turn's text is cleaned on its own, and only then labelled. The
 * labels are the part we control and the part an injection would want to
 * forge — which means this order is also strictly safer than relaxing the
 * pattern would have been: someone writing "User: ..." inside their own
 * message cannot fabricate a turn here, because their forged label is scrubbed
 * as content while ours is added afterwards as structure.
 */
function buildVerbatimTail(messages: { role: string; parts: unknown }[]): string {
  const lines: string[] = [];
  for (const message of messages.slice(-VERBATIM_TAIL_TURNS)) {
    const text = clean(textFromMessageParts(message.parts));
    if (!text) continue;
    lines.push(`${message.role === "user" ? "They" : "You"} said: ${text}`);
  }

  // Trim from the oldest end until it fits.
  while (lines.length > 1 && lines.join("\n").length > VERBATIM_TAIL_MAX_CHARS) {
    lines.shift();
  }
  const tail = lines.join("\n");
  return tail.length > VERBATIM_TAIL_MAX_CHARS
    ? `${tail.slice(0, VERBATIM_TAIL_MAX_CHARS)}…`
    : tail;
}

export type SessionContextBrief = {
  /** The composed, sanitized block, ready to be stored and injected. */
  brief: string;
  /** `createdAt` of the newest main-thread message this was built from — the
   * topic's age, which is what frames it later. */
  topicAt: Date;
};

export type BuildSessionContextBriefOptions = {
  userId: string;
  /** The session's technique, when it has one — used only for the "you've
   * done this before" section. Null for a generic session. */
  techniqueId?: string | null;
  defer?: Defer;
};

/**
 * Composes a session's context brief, or returns null when there's nothing
 * worth composing: no main thread, an empty current topic, or a topic whose
 * messages carry no text at all (a window that opens on a tapped quick-action
 * card can look exactly like this — see `getMainThreadTopicWindow`). Null is a
 * first-class outcome, not a failure: the session then runs with no context
 * block, exactly as it did before this existed, which is far better than
 * telling the model there's background it can't see.
 *
 * Only the first section costs a model call. The rest are three indexed reads
 * that run concurrently with it.
 *
 * Errors propagate — a caller that can't compose a brief should still open the
 * session, so every call site wraps this in its own try/catch rather than
 * having it swallow failures into a half-built brief. Same convention as
 * `classifyTopicShift`.
 */
export async function buildSessionContextBrief({
  userId,
  techniqueId,
  defer,
}: BuildSessionContextBriefOptions): Promise<SessionContextBrief | null> {
  const window = await getMainThreadTopicWindow(userId);
  if (!window) return null;

  const transcript = buildTranscript(window.messages as TranscriptMessage[]);
  if (!transcript) return null;

  const [summary, pastSessions, checkins, goals] = await Promise.all([
    runGenerateObject({
      userId,
      feature: "session_topic_brief",
      schema: SessionContextBriefSchema,
      system: SYSTEM_PROMPT,
      prompt: buildPrompt(transcript),
      defer,
    }),
    techniqueId
      ? listCompletedTechniqueSessions(userId, techniqueId, PAST_SESSIONS)
      : Promise.resolve([]),
    listRecentCheckins(userId, RECENT_CHECKINS),
    listGoals(userId),
  ]);

  const sections: string[] = [];

  // Every untrusted leaf is cleaned as it enters the composition, and the
  // assembled block is never re-scrubbed. That ordering is the design, not a
  // detail: `sanitizeInjectedText` drops any line that reads as a role
  // delimiter, and this block's own structural lines ("They said: …") are
  // exactly that shape. A final pass over the assembly would work only for as
  // long as nobody reworded a heading, and would then silently eat a whole
  // section. Sanitize the leaves; trust the structure you built yourself.
  const summaryLines = [
    ["Working on", summary.workingOn],
    ["Already tried", summary.tried],
    ["How it's landing", summary.landing],
    ["What they wanted from a practice", summary.wanted],
  ]
    .map(([label, value]) => {
      const cleaned = value ? clean(value) : "";
      return cleaned ? `${label}: ${cleaned}` : null;
    })
    .filter((line): line is string => line !== null);

  // Nothing survived the scrub, so there's nothing to hand over. Same
  // first-class null as an empty topic window.
  if (summaryLines.length === 0) return null;
  sections.push(summaryLines.join("\n"));

  const tail = buildVerbatimTail(window.messages);
  if (tail) {
    sections.push(`In their own words, most recent last:\n${tail}`);
  }

  if (pastSessions.length > 0) {
    const lines = pastSessions
      .map((session) => {
        const cleaned = clean(session.outcomeSummary);
        return cleaned ? `- ${day(session.completedAt)}: ${cleaned}` : null;
      })
      .filter((line): line is string => line !== null);
    if (lines.length > 0) {
      sections.push(`They've run this technique before, and ended on:\n${lines.join("\n")}`);
    }
  }

  if (checkins.length > 0) {
    // Oldest first, so the trend reads left to right. Notes are deliberately
    // left out — long free text, and the rating plus tags is what a session
    // can actually use for the "how do you feel now vs when you started"
    // question it closes on. Tags still get cleaned: they're generated from
    // the person's own check-in notes (CheckinTagVocabulary), not a fixed list.
    const lines = [...checkins].reverse().map((checkin) => {
      const tags = checkin.tags.map(clean).filter(Boolean);
      const suffix = tags.length > 0 ? ` · ${tags.join(", ")}` : "";
      return `- ${day(checkin.createdAt)}: ${checkin.rating}/10${suffix}`;
    });
    sections.push(`Their recent check-ins:\n${lines.join("\n")}`);
  }

  const active = goals.filter((goal) => goal.status === "progressing").slice(0, ACTIVE_GOALS);
  if (active.length > 0) {
    const labels = active.map((goal) => clean(goal.label)).filter(Boolean);
    if (labels.length > 0) {
      sections.push(`Goals they're working on: ${labels.join(" · ")}`);
    }
  }

  const brief = sections.join("\n\n");

  return { brief, topicAt: window.topicAt };
}
