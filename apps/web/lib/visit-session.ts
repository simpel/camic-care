/**
 * Distinguishes a fresh "visit" to the main thread (#102) from someone still
 * mid-conversation who just reloaded or navigated back. A full page load
 * always re-renders the same persisted thread, so "new visit" can't be
 * inferred from mount alone — it's a rolling idle timer, renewed on every
 * message sent. Stored in a cookie (not localStorage) so the *server* can
 * read the same value the client would, and render the correct initial
 * layout in the first response — no client-only correction, no hydration
 * mismatch. See `visit-session-server.ts` for the server-side read.
 */
const LAST_ACTIVE_COOKIE = "camic-main-thread-active-at";

/** A visit older than this counts as over — the next arrival starts fresh
 * (centered composer + greeting) instead of dropping back into the
 * scrolling transcript mid-thread. */
export const IDLE_LIMIT_MS = 30 * 60 * 1000;

function readCookie(name: string): string | undefined {
	const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
	return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

/** True when there's no recent activity recorded, i.e. this render should
 * treat the visitor as newly arrived. Silently defaults to "new" if the
 * cookie is unavailable or unparseable. Client-only — use
 * `isNewVisitServer` from `visit-session-server.ts` in a Server Component. */
export function isNewVisit(): boolean {
	try {
		const last = Number(readCookie(LAST_ACTIVE_COOKIE) ?? "");
		return !last || Date.now() - last > IDLE_LIMIT_MS;
	} catch {
		return true;
	}
}

/** Renews the visit — called whenever the visitor actually sends a message,
 * so the idle clock resets on activity rather than on mere presence. A long
 * max-age (well past `IDLE_LIMIT_MS`) is fine: staleness is decided by the
 * timestamp comparison above, not cookie expiry. */
export function touchVisit(): void {
	try {
		const maxAgeSeconds = 60 * 60 * 24 * 30;
		document.cookie = `${LAST_ACTIVE_COOKIE}=${Date.now()}; path=/; max-age=${maxAgeSeconds}; samesite=lax`;
	} catch {
		// Losing the write just means the next reload treats this as a new
		// visit again, not a crash.
	}
}
