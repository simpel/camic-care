import type { DirectQuickAction } from "@/src/features/chat/quick-action-cards";

/**
 * Carries a `/` landing composer quick-action tap (Check in / Gain insights
 * / Goals) to `/you` the same way pending-message.ts carries typed text —
 * `sessionStorage` survives the navigation, `/you`'s mount effect consumes
 * it once. Kept as its own key/module rather than folded into
 * pending-message's string so the two can never be confused for one
 * another: a direct action is JSON, a pending message is raw text.
 */
const PENDING_DIRECT_ACTION_KEY = "camic:pending-direct-action";

/** Stash `direct` before navigating to `/you`. Silently no-ops if storage is
 * unavailable — losing the stash just means the quick action's card never
 * appears, not a crash. */
export function stashPendingDirectAction(direct: DirectQuickAction): void {
	try {
		sessionStorage.setItem(PENDING_DIRECT_ACTION_KEY, JSON.stringify(direct));
	} catch {
		// See above.
	}
}

/** Reads and clears the stashed action, if any. Clearing happens immediately
 * so a later mount (e.g. a second effect run) never replays it. */
export function consumePendingDirectAction(): DirectQuickAction | null {
	try {
		const value = sessionStorage.getItem(PENDING_DIRECT_ACTION_KEY);
		if (value === null) return null;
		sessionStorage.removeItem(PENDING_DIRECT_ACTION_KEY);
		return JSON.parse(value) as DirectQuickAction;
	} catch {
		return null;
	}
}

/**
 * The stash above only ever gets *read* on mount, so it does nothing when
 * `/you`'s `ChatClient` is already mounted and the visitor is already on
 * `/you` — `router.push("/you")` from there is a no-op navigation (same
 * URL), so nothing remounts to trigger the read. The header nav (the only
 * caller so far, `header-nav-actions.ts`) dispatches this event alongside
 * the stash so an already-mounted `ChatClient` can run the action directly
 * instead of relying on a remount that may never happen.
 */
export const MAIN_NAV_ACTION_EVENT = "camic:main-nav-action";

export function dispatchMainNavAction(direct: DirectQuickAction): void {
	window.dispatchEvent(new CustomEvent<DirectQuickAction>(MAIN_NAV_ACTION_EVENT, { detail: direct }));
}
