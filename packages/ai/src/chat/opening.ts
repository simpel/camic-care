import "server-only";
import { z } from "zod";
import {
  findResumableSession,
  getCheckinTrend,
  getIntakeState,
  type CheckinTrend,
  type ResumableSession,
} from "@repo/db/queries";
import { UsageLimitError } from "@repo/billing";
import { getCachedInsight } from "../insights";
import { runGenerateObject } from "../run-llm";

const DEFAULT_WINDOW_DAYS = 90;

/** How far back the greeting's activity line looks — a week of context is
 * plenty for one sentence, and capping it keeps the grounding (and the
 * model's read of it) small regardless of how long the visitor's been gone. */
const RECENT_ACTIVITY_WINDOW_DAYS = 7;

/** The opening turn: one combined sentence about how things have been going,
 * plus the unfinished session the greeting is offering to resume, if any
 * (#101/#102) — carried separately since the surface draws it as its own
 * row rather than folding it into the sentence. */
export type Opening = {
  sentence: string;
  resume: ResumableSession | null;
};

const OpeningLineSchema = z.object({
  // One clause, no closing punctuation required from the model — the caller
  // appends both the period and "What's on your mind?" itself, so the model
  // never has to get the app's own boilerplate right.
  line: z.string().min(1).max(200),
});

function buildPrompt(activity: CheckinTrend): string {
  return [
    "You are writing one short clause for the greeting a user sees when they open a self-guided " +
      "therapy-technique app's chat. It should reflect on their check-in activity from the last " +
      `${RECENT_ACTIVITY_WINDOW_DAYS} days, given below as JSON — day-granularity dates and 1-10 ` +
      "mood ratings only, no free text.",
    "",
    JSON.stringify(activity),
    "",
    "Rules:",
    "- Exactly one short clause, not a full message — no greeting, no question, no sign-off. The " +
      'app adds its own greeting before this and "What\'s on your mind?" after it.',
    "- Ground every claim ONLY in the numbers above. Never invent a specific day, rating, streak, " +
      "or anything not present in the data.",
    "- If `checkinCount` is 0, don't speculate about why or read it as a lapse — a neutral, " +
      "inviting line (or none of the check-in data at all) is fine.",
    "- Never diagnose, alarm, or use clinical language. Warm, casual, second person (\"you\").",
  ].join("\n");
}

/** Falls back to a plain templated clause (same shape the sentence used to
 * be, before this went through the model) when the LLM call fails or the
 * user is out of usage — the greeting must never break the homepage over
 * one best-effort sentence. */
function fallbackLine(activity: CheckinTrend): string | null {
  if (activity.checkinCount === 0) return null;
  switch (activity.trend) {
    case "up":
      return "Check-ins show a positive trend";
    case "down":
      return "Check-ins show a bit of a dip lately";
    case "steady":
      return "Check-ins have been steady";
    case "new":
      return null;
  }
}

async function generateActivityLine(userId: string, activity: CheckinTrend): Promise<string | null> {
  try {
    const { line } = await runGenerateObject({
      userId,
      feature: "opening_greeting",
      schema: OpeningLineSchema,
      prompt: buildPrompt(activity),
    });
    return line;
  } catch (err) {
    // A free/out-of-allowance user hits this on every landing (`/` runs
    // getOpening on every plain visit) — expected and frequent, not a bug,
    // so it falls back quietly. Anything else is a real provider/schema
    // failure and is worth the log.
    if (!(err instanceof UsageLimitError)) {
      console.error("[opening] falling back to a templated greeting line", err);
    }
    return fallbackLine(activity);
  }
}

/**
 * The login greeting's sentence: one short, model-written clause reflecting
 * on the user's last 7 days of check-in activity (numbers only — see
 * `buildPrompt`), a cheap extraction-tier call same as the rest of that tier.
 * An active early warning outranks this entirely and is returned alone,
 * serious enough that padding it with the usual sentence would dilute it —
 * and skips the extra call, since there's nothing left for it to add. The
 * resume offer rides alongside either branch — the session stays open
 * regardless of which sentence greets the visitor.
 */
export async function getOpening(userId: string): Promise<Opening> {
  const [resume, patterns, activity, intake] = await Promise.all([
    findResumableSession(userId),
    getCachedInsight(userId, "patterns", DEFAULT_WINDOW_DAYS),
    getCheckinTrend(userId, RECENT_ACTIVITY_WINDOW_DAYS),
    getIntakeState(userId),
  ]);

  // Nobody has said anything yet, so there is nothing to reflect back and no
  // model call worth making — the first thing this person sees is an offer to
  // tell you about themselves, and the intake brief in the system prompt
  // takes it from there once they reply.
  if (intake.status === "not_started" && intake.notes.length === 0) {
    return { sentence: INTAKE_OPENING, resume };
  }

  if (patterns?.earlyWarning?.active) {
    return { sentence: patterns.earlyWarning.message, resume };
  }

  const line = await generateActivityLine(userId, activity);
  const sentence = line ? `${line}. What's on your mind?` : "What's on your mind?";

  return { sentence, resume };
}

/**
 * What a brand-new account is greeted with, before a single thing is known
 * about them. Fixed text rather than a model call: there's no history to
 * reflect on, and the one greeting that has to land is the one nobody has any
 * reason to trust yet.
 *
 * It says what's about to happen and that none of it is compulsory, then asks
 * one open question — the same three things the intake brief tells the model
 * to keep doing for the rest of the conversation.
 */
export const INTAKE_OPENING =
  "Before we get going, I'd like to hear a bit about you — what's brought you " +
  "here, and what things have been like. Skip anything you'd rather not answer. " +
  "So: what's going on at the moment?";

/** Quick-start buttons for an opening line that came from somewhere else — a
 * clicked session invite, whose line is already about one specific pattern.
 * The offer is a way in, not a menu of everything. */
export const INVITE_OPENING_OPTIONS: string[] = [
  "Talk it through",
  "Log how I'm feeling",
  "Suggest a technique",
];
