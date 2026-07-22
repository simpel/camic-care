const DEFAULT_APP_URL = "http://localhost:3000";

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? DEFAULT_APP_URL;
}

/** Absolute URL for `path` on the web app, e.g. `/dashboard`. */
export function siteUrl(path: string): string {
  return `${appUrl()}${path}`;
}

/** Deep link to one saved session/conversation summary on the sessions page. */
export function sessionUrl(id: string): string {
  return siteUrl(`/dashboard/sessions#${id}`);
}

/** Deep link to one in-app chat thread. */
export function threadUrl(threadId: string): string {
  return siteUrl(`/dashboard/chat/${threadId}`);
}

/**
 * The canonical deep link for a session, whichever surface it came from:
 * an "app" summary lives behind its ChatThread (the live conversation the
 * dashboard also links to), a "claude" summary behind the sessions page.
 * Keeps one identity per conversation across every surface.
 */
export function sessionUrlFor(session: { id: string; threadId: string | null }): string {
  return session.threadId ? threadUrl(session.threadId) : sessionUrl(session.id);
}

/** The full list of the user's saved sessions. */
export function sessionsListUrl(): string {
  return siteUrl("/dashboard/sessions");
}

/** The user's dashboard — recent sessions, mood chart, technique usage. */
export function dashboardUrl(): string {
  return siteUrl("/dashboard");
}

/** The paid-tier deep insights dashboard — themes/trajectory, technique
 * effectiveness, and mood patterns/triggers/goals, with charts. */
export function insightsUrl(): string {
  return siteUrl("/dashboard/insights");
}

/** The public pricing page, for upselling paid-only tools/features. */
export function pricingUrl(): string {
  return siteUrl("/pricing");
}

/** A technique's detail page. */
export function techniqueUrl(slug: string): string {
  return siteUrl(`/techniques/${slug}`);
}
