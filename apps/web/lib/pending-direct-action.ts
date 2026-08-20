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

/**
 * A stashed action plus whether running it opens a new topic.
 *
 * `newTopic` distinguishes the two callers, which the action alone can't:
 * the `/` landing cards are a deliberate fresh start (that page is "start a
 * visit" and nothing else — same reasoning as `pending-message.ts`'s
 * `isNewTopicEntry`), while the header nav's Sessions/Insights links are a
 * lookup in the middle of whatever is already being discussed. Same action,
 * same stash, different answer — so the flag travels with it rather than
 * being inferred at the other end.
 */
export type PendingDirectAction = {
	action: DirectQuickAction;
	newTopic: boolean;
};

/** Stash `action` before navigating to `/you`. Silently no-ops if storage is
 * unavailable — losing the stash just means the quick action's card never
 * appears, not a crash. */
export function stashPendingDirectAction(
	action: DirectQuickAction,
	{ newTopic = false }: { newTopic?: boolean } = {},
): void {
	try {
		sessionStorage.setItem(PENDING_DIRECT_ACTION_KEY, JSON.stringify({ action, newTopic }));
	} catch {
		// See above.
	}
}

/** Reads and clears the stashed action, if any. Clearing happens immediately
 * so a later mount (e.g. a second effect run) never replays it.
 *
 * Tolerates the pre-`newTopic` shape (a bare `DirectQuickAction`), which is
 * what a tab that loaded the previous deploy still has sitting in its
 * `sessionStorage` — that action should still run, just without opening a
 * topic. */
export function consumePendingDirectAction(): PendingDirectAction | null {
	try {
		const value = sessionStorage.getItem(PENDING_DIRECT_ACTION_KEY);
		if (value === null) return null;
		sessionStorage.removeItem(PENDING_DIRECT_ACTION_KEY);
		const parsed = JSON.parse(value) as PendingDirectAction | DirectQuickAction;
		if ("toolType" in parsed) return { action: parsed, newTopic: false };
		return { action: parsed.action, newTopic: parsed.newTopic === true };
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
