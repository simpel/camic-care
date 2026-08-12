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
