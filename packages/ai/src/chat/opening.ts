import {
  findResumableSession,
  getCheckinStreak,
  listConversationSummaries,
  type ResumableSession,
} from "@repo/db/queries";
import { getCachedInsight, topRecommendedTechniques } from "../insights";

const DEFAULT_WINDOW_DAYS = 90;
/** A session more recent than this is worth calling back to by name; older
 * than this and "last time we talked about X" would read as stale. */
const RECENT_SESSION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** Never surface more than this many lines in the greeting — a couple of
 * short, skimmable lines, never a wall of text. */
const MAX_OPENING_LINES = 2;

/** Ascending check-in-streak day counts worth calling out in the greeting.
 * Deliberately sparse and milestone-based: a 1- or 2-day streak is just
 * "you checked in", which adds nothing, so the line only appears at these
 * thresholds (and never repeats a lower one once a higher is passed). 30 is
 * the top named tier — anything beyond it still celebrates as "30+". */
const STREAK_MILESTONES = [3, 7, 14, 30] as const;

/** The highest milestone `current` has reached, or null if it hasn't hit
 * the first one yet. Pure, so it stays deterministic alongside the streak
 * computation itself. */
function streakMilestone(current: number): number | null {
  let hit: number | null = null;
  for (const threshold of STREAK_MILESTONES) {
    if (current >= threshold) hit = threshold;
  }
  return hit;
}

/** The opening turn: a couple of short lines, plus the quick-start options
 * the chat UI renders as buttons under them (see `MAX_OPENING_OPTIONS`).
 * `resume` is the unfinished session the greeting is offering, if any — the
 * offer itself is already in `lines`/`options`, this just hands the surface
 * enough to open it directly (#101/#102). */
export type Opening = {
  lines: string[];
  options: string[];
  resume: ResumableSession | null;
};

/** Buttons are a shortcut, not a menu — past three, picking one is more work
 * than typing. */
const MAX_OPENING_OPTIONS = 3;

/** Always-available quick starts, in the order they're worth offering. Each
 * one reads as a thing the assistant will then do (and, for the first two,
 * immediately reaches for a tool to do it), so a tap opens the session on
 * something concrete instead of on "so, what's up?". */
const BASE_OPTIONS = ["Log how I'm feeling", "Suggest a technique"] as const;

/**
 * Short, template-based lines for the login greeting (at most
 * `MAX_OPENING_LINES`) plus matching quick-start buttons, in priority order:
 * an active early warning outranks everything else and is returned alone;
 * otherwise, session continuity, a technique recommendation, and a recent
 * theme are combined (highest priority first) up to the cap. Deliberately
 * read-only — the insight checks go through `getCachedInsight` (never
 * `getInsight`) and the session check is a plain indexed query — so this
 * never triggers an LLM compute. `/you/session` renders on every
 * start-a-session click, and the insight cache's fingerprint changes on
 * nearly every new chat message, so anything that could recompute here would
 * mean a real model call (and real latency) most times — this only ever
 * reads whatever is already sitting in the cache or the database, and falls
 * back to no lines at all if there's nothing usable yet.
 */
export async function getOpening(userId: string): Promise<Opening> {
  // An unfinished session is offered on every landing (#101/#102) — it rides
  // alongside the lines below rather than competing for one of the two, since
  // the surface draws it as its own resume row, not as a sentence.
  const resume = await findResumableSession(userId);

  const patterns = await getCachedInsight(userId, "patterns", DEFAULT_WINDOW_DAYS);
  if (patterns?.earlyWarning?.active) {
    // Serious enough to stand alone — a second line would dilute it. The
    // buttons stay deliberately soft here: the line is already a nudge, and
    // the one thing worth offering is a way in that isn't "type it all out".
    return {
      lines: [patterns.earlyWarning.message],
      options: ["Talk it through", ...BASE_OPTIONS].slice(0, MAX_OPENING_OPTIONS),
      resume,
    };
  }

  // Each candidate line carries the button that follows from it, so a line
  // that loses out to MAX_OPENING_LINES takes its button with it — a "Try
  // Box breathing" offer sitting under a greeting that never mentioned the
  // technique reads like the app lost its train of thought.
  const candidates: { line: string; option?: string }[] = [];

  const [recentSession] = await listConversationSummaries(userId, 1);
  if (recentSession && Date.now() - recentSession.createdAt.getTime() <= RECENT_SESSION_WINDOW_MS) {
    candidates.push({
      line: `Last time we talked about ${recentSession.title}.`,
      option: "Pick up from last time",
    });
  }

  // A check-in streak milestone — a positive, motivating nudge that sits
  // just under session continuity in the chain. Only meaningful thresholds
  // surface (see STREAK_MILESTONES); a 1-2 day streak says nothing worth a
  // line. Read from the same indexed MoodCheckin rows as the rest of /you,
  // so it never triggers an LLM compute.
  const { current: streak } = await getCheckinStreak(userId);
  const milestone = streakMilestone(streak);
  if (milestone !== null) {
    candidates.push({
      line:
        milestone >= 30
          ? `That's a ${streak}-day check-in streak — remarkable consistency. Keep going?`
          : `You're on a ${streak}-day check-in streak — nice consistency. Keep it going?`,
    });
  }

  const effectiveness = await getCachedInsight(userId, "effectiveness", DEFAULT_WINDOW_DAYS);
  const [topTechnique] = effectiveness ? topRecommendedTechniques(effectiveness, 1) : [];
  if (topTechnique) {
    candidates.push({
      line: `${topTechnique.name} has measurably helped before — want to try it again?`,
      // The line already names it, so the button is the yes — which also
      // hands the model the technique's name to search for on turn one.
      option: `Try ${topTechnique.name}`,
    });
  } else {
    const themes = await getCachedInsight(userId, "themes", DEFAULT_WINDOW_DAYS);
    const latestTheme = themes?.themes
      .slice()
      .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen))[0];
    if (latestTheme) {
      candidates.push({
        line: `I've noticed ${latestTheme.label.toLowerCase()} has come up a bit recently.`,
      });
    }
  }

  const shown = candidates.slice(0, MAX_OPENING_LINES);
  const contextual = shown
    .map(({ option }) => option)
    .filter((option): option is string => option !== undefined);

  // Contextual options first, then the standing ones — minus "Suggest a
  // technique", which is redundant once a specific "Try X" is already there.
  const namesATechnique = contextual.some((option) => option.startsWith("Try "));
  const standing = namesATechnique
    ? BASE_OPTIONS.filter((option) => option !== "Suggest a technique")
    : BASE_OPTIONS;

  return {
    lines: shown.map(({ line }) => line),
    options: [...contextual, ...standing].slice(0, MAX_OPENING_OPTIONS),
    resume,
  };
}

/** Quick-start buttons for an opening line that came from somewhere else — a
 * clicked session invite, whose line is already about one specific pattern.
 * The offer is a way in, not a menu of everything. */
export const INVITE_OPENING_OPTIONS: string[] = ["Talk it through", ...BASE_OPTIONS].slice(
  0,
  MAX_OPENING_OPTIONS,
);
