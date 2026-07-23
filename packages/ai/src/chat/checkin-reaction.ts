import { analyzeSessions, type MoodStats } from "@repo/db/queries";
import { getCachedInsight } from "../insights";
import { runGenerateText, type Defer } from "../run-llm";
import { CHAT_SYSTEM_PROMPT } from "./system-prompt";

/** Same window `/you/insights` and reports ground their numbers in, so a
 * check-in reaction's "here's your trend" comment lines up with what the
 * user sees elsewhere rather than being computed over some other range. */
const TREND_WINDOW_DAYS = 90;

const FALLBACK_STARTER = "What's on your mind today?";

type ReactionGrounding = {
  score: number;
  mood: MoodStats;
  earlyWarningActive: boolean;
};

function buildPrompt({ score, mood, earlyWarningActive }: ReactionGrounding): string {
  return [
    "The user just tapped a button in a weekly check-in email to record how they're " +
      `feeling right now: ${score} out of 10 (1 = very low/distressed, 5-6 = okay/neutral, ` +
      "10 = very good). This is the opening message of a brand-new chat thread — they " +
      "haven't said anything yet, this is the first thing they'll read.",
    "",
    "Here is the only data you may ground your reply in — their mood check-in history " +
      `over the last ${TREND_WINDOW_DAYS} days, computed independently of the score they ` +
      "just gave (so it reflects check-ins before this one):",
    JSON.stringify(mood),
    earlyWarningActive
      ? "Their check-ins this past week have also been trending lower than the week " +
          "before — a supportive, non-alarmed heads-up already went out on their dashboard " +
          "for that, so you don't need to raise it as new information, but it's fair " +
          "context for how you respond."
      : "",
    "",
    "Write ONE short message (2-4 sentences) that:",
    "1. Acknowledges the score they just picked, in your own words, warm and not " +
      "clinical.",
    "2. Comments on it grounded ONLY in the mood-history data above — e.g. how it " +
      "compares to their recent average or trend. If checkinCount is 0 or averageRating " +
      "is null, there's no prior history — say so plainly instead of inventing a " +
      "comparison (this may be their first check-in).",
    "3. Ends with exactly one open, inviting question that gives them something concrete " +
      "to start talking about — not a generic \"how are you feeling\" restated, since " +
      "they just answered that.",
    "",
    "Never invent a number, a past conversation, or a diagnosis. Address them as \"you\".",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Generates the assistant's opening line for a ChatThread created from a
 * weekly check-in email click (see apps/web/app/api/checkin-prompts/click/
 * route.ts): one warm message that acknowledges the score the user just
 * picked, comments on it against their own recent mood history, and ends
 * with a conversation starter. Reuses CHAT_SYSTEM_PROMPT as the system
 * prompt so the voice matches the thread the user is about to continue in,
 * even though this call itself makes no tool calls.
 *
 * Never throws on the LLM call failing to produce something reasonable —
 * `runGenerateText` can still throw on entitlement/rate-limit errors, which
 * callers must handle, but a degenerate/empty completion falls back to a
 * plain opening line rather than leaving the thread with no first message.
 */
export async function generateCheckinReactionMessage(
  userId: string,
  score: number,
  opts?: { defer?: Defer },
): Promise<string> {
  const [mood, patterns] = await Promise.all([
    analyzeSessions(userId, TREND_WINDOW_DAYS).then((a) => a.mood),
    // Cached-only read, same as the /you opening line (getOpeningInsightsLine)
    // — never forces a fresh LLM computation just to greet the user.
    getCachedInsight(userId, "patterns", TREND_WINDOW_DAYS),
  ]);

  const text = await runGenerateText({
    userId,
    feature: "checkin_reaction",
    system: CHAT_SYSTEM_PROMPT,
    prompt: buildPrompt({
      score,
      mood,
      earlyWarningActive: patterns?.earlyWarning?.active ?? false,
    }),
    defer: opts?.defer,
  });

  return text.trim() || FALLBACK_STARTER;
}
