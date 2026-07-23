const DEFAULT_APP_URL = "http://localhost:3000";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_APP_URL;
}

/** Absolute URL for `path` on the web app, e.g. `/you`. */
export function siteUrl(path: string): string {
  return `${appUrl()}${path}`;
}

/** Deep link to one saved session/conversation summary at /you/sessions.
 * Falls back to the raw id for a pre-backfill legacy row with no slug yet. */
export function sessionUrl(id: string, slug?: string | null): string {
  return siteUrl(`/you/sessions/${slug ?? id}`);
}

/** Deep link to one in-app chat thread at /you/sessions. */
export function threadUrl(threadId: string, slug?: string | null): string {
  return siteUrl(`/you/sessions/${slug ?? threadId}`);
}

/**
 * The canonical deep link for a session, whichever surface it came from —
 * both "app" (in-app chat thread) and "claude" (a saved summary) sessions
 * resolve under the same unified /you/sessions/{slug} route. An "app"
 * session's own `slug` describes the *summary* row, not the live thread —
 * `threadSlug` (the linked ChatThread's own slug) is what the link actually
 * needs there.
 */
export function sessionUrlFor(session: {
  id: string;
  slug?: string | null;
  threadId: string | null;
  threadSlug?: string | null;
}): string {
  return session.threadId
    ? threadUrl(session.threadId, session.threadSlug)
    : sessionUrl(session.id, session.slug);
}

/** The full list of the user's saved sessions. */
export function sessionsListUrl(): string {
  return siteUrl("/you/sessions");
}

/** The user's chat-first home. */
export function youUrl(): string {
  return siteUrl("/you");
}

/** The paid-tier deep insights page — themes/trajectory, technique
 * effectiveness, mood patterns/triggers/goals, and technique usage, with
 * charts. */
export function insightsUrl(): string {
  return siteUrl("/you/insights");
}

/** The public pricing page, for upselling paid-only tools/features. */
export function pricingUrl(): string {
  return siteUrl("/pricing");
}

/** The user's saved goals page. */
export function goalsUrl(): string {
  return siteUrl("/you/goals");
}

/** A technique's detail page. */
export function techniqueUrl(slug: string): string {
  return siteUrl(`/techniques/${slug}`);
}
