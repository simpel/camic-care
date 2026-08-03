const DEFAULT_APP_URL = "http://localhost:3000";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_APP_URL;
}

/** Absolute URL for `path` on the web app, e.g. `/sessions/abc`. */
export function siteUrl(path: string): string {
  return `${appUrl()}${path}`;
}

/** Deep link to one saved session/conversation summary at /sessions.
 * Falls back to the raw id for a pre-backfill legacy row with no slug yet. */
export function sessionUrl(id: string, slug?: string | null): string {
  return siteUrl(`/sessions/${slug ?? id}`);
}

/** Deep link to one in-app chat thread at /sessions. */
export function threadUrl(threadId: string, slug?: string | null): string {
  return siteUrl(`/sessions/${slug ?? threadId}`);
}

/**
 * The canonical deep link for a session, whichever surface it came from —
 * both "app" (in-app chat thread) and "claude" (a saved summary) sessions
 * resolve under the same unified /sessions/{slug} route. An "app"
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

/** The user's chat-first home — also the fallback link for insights/goals/
 * check-ins, which have no dedicated pages: the model surfaces that data
 * itself via the equivalent MCP tools, so their `url` fields just point
 * back here. */
export function youUrl(): string {
  return siteUrl("/");
}

export function insightsUrl(): string {
  return youUrl();
}

/** The public pricing page, for upselling paid-only tools/features. */
export function pricingUrl(): string {
  return siteUrl("/pricing");
}

export function goalsUrl(): string {
  return youUrl();
}

/** A technique's detail page. */
export function techniqueUrl(slug: string): string {
  return siteUrl(`/techniques/${slug}`);
}
