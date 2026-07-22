import { getCachedInsight } from "../insights";

const DEFAULT_WINDOW_DAYS = 90;

/**
 * A short, template-based line for the /you login greeting, summarizing the
 * user's latest wellbeing insight — deliberately read-only against the
 * `Insight` cache (`getCachedInsight`, never `getInsight`) so this never
 * triggers an LLM compute. `/you` renders on every login, and the insight
 * cache's fingerprint changes on nearly every new chat message, so anything
 * that could recompute here would mean a real model call (and real latency)
 * on most logins — this only ever reads whatever is already sitting in the
 * cache, and returns `null` if there's nothing usable yet.
 */
export async function getOpeningInsightsLine(userId: string): Promise<string | null> {
  const patterns = await getCachedInsight(userId, "patterns", DEFAULT_WINDOW_DAYS);
  if (patterns?.earlyWarning?.active) {
    return patterns.earlyWarning.message;
  }

  const themes = await getCachedInsight(userId, "themes", DEFAULT_WINDOW_DAYS);
  const latestTheme = themes?.themes
    .slice()
    .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen))[0];
  if (latestTheme) {
    return `I've noticed ${latestTheme.label.toLowerCase()} has come up a bit recently.`;
  }

  return null;
}
