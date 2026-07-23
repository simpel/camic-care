import { getCheckinStreak, listConversationSummaries } from "@repo/db/queries";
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

/**
 * Short, template-based lines for the /you login greeting (at most
 * `MAX_OPENING_LINES`), in priority order: an active early warning outranks
 * everything else and is returned alone; otherwise, session continuity, a
 * technique recommendation, and a recent theme are combined (highest
 * priority first) up to the cap. Deliberately read-only — the insight
 * checks go through `getCachedInsight` (never `getInsight`) and the session
 * check is a plain indexed query — so this never triggers an LLM compute.
 * `/you` renders on every login, and the insight cache's fingerprint
 * changes on nearly every new chat message, so anything that could
 * recompute here would mean a real model call (and real latency) on most
 * logins — this only ever reads whatever is already sitting in the cache
 * or the database, and returns `[]` if there's nothing usable yet.
 */
export async function getOpeningInsightsLines(userId: string): Promise<string[]> {
  const patterns = await getCachedInsight(userId, "patterns", DEFAULT_WINDOW_DAYS);
  if (patterns?.earlyWarning?.active) {
    // Serious enough to stand alone — a second line would dilute it.
    return [patterns.earlyWarning.message];
  }

  const lines: string[] = [];

  const [recentSession] = await listConversationSummaries(userId, 1);
  if (recentSession && Date.now() - recentSession.createdAt.getTime() <= RECENT_SESSION_WINDOW_MS) {
    lines.push(`Last time we talked about ${recentSession.title}.`);
  }

  // A check-in streak milestone — a positive, motivating nudge that sits
  // just under session continuity in the chain. Only meaningful thresholds
  // surface (see STREAK_MILESTONES); a 1-2 day streak says nothing worth a
  // line. Read from the same indexed MoodCheckin rows as the rest of /you,
  // so it never triggers an LLM compute.
  const { current: streak } = await getCheckinStreak(userId);
  const milestone = streakMilestone(streak);
  if (milestone !== null) {
    lines.push(
      milestone >= 30
        ? `That's a ${streak}-day check-in streak — remarkable consistency. Keep going?`
        : `You're on a ${streak}-day check-in streak — nice consistency. Keep it going?`,
    );
  }

  const effectiveness = await getCachedInsight(userId, "effectiveness", DEFAULT_WINDOW_DAYS);
  const [topTechnique] = effectiveness ? topRecommendedTechniques(effectiveness, 1) : [];
  if (topTechnique) {
    lines.push(`${topTechnique.name} has measurably helped before — want to try it again?`);
  } else {
    const themes = await getCachedInsight(userId, "themes", DEFAULT_WINDOW_DAYS);
    const latestTheme = themes?.themes
      .slice()
      .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen))[0];
    if (latestTheme) {
      lines.push(`I've noticed ${latestTheme.label.toLowerCase()} has come up a bit recently.`);
    }
  }

  return lines.slice(0, MAX_OPENING_LINES);
}
