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
