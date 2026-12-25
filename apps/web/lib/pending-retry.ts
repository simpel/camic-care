/**
 * Carries the user message that triggered a `usage_limit` 402 across the trip
 * to Stripe Checkout and back (`/checkout/return`) — that message is never
 * persisted server-side (see `app/api/chat/route.ts`), so `useChatErrors` stashes
 * it here right before it would otherwise be lost, and resends it once the
 * upgrade completes. Keyed by pathname rather than thread id since a blocked
 * main thread (`/you`) and a blocked session thread (`/sessions/{slug}`) can
 * coexist and must not clobber each other.
 */
const PREFIX = "camic:pending-retry:";

/** Stash `text` for `pathname`. Silently no-ops if storage is unavailable —
 * losing the stash just means the thread doesn't auto-continue, not a crash. */
export function stashPendingRetry(pathname: string, text: string): void {
	try {
		sessionStorage.setItem(PREFIX + pathname, text);
	} catch {
		// See above.
	}
}

/** Reads and clears the stashed message for `pathname`, if any. Clearing
 * happens immediately so a later mount never replays it. */
export function consumePendingRetry(pathname: string): string | null {
	try {
		const key = PREFIX + pathname;
		const value = sessionStorage.getItem(key);
		if (value !== null) sessionStorage.removeItem(key);
		return value;
	} catch {
		return null;
	}
}
