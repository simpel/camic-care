import { dispatchMainNavAction, stashPendingDirectAction } from "@/lib/pending-direct-action";
import type { DirectQuickAction } from "@/src/features/chat/quick-action-cards";

/**
 * "Sessions" and "Insights" aren't standalone pages (#? — a nav click
 * should land the same tool card `chat-client.tsx`'s own quick-action row
 * renders, not a bespoke dashboard) — clicking either stashes the matching
 * `DirectQuickAction` and sends the visitor to `/you`, same mechanism the
 * `/` landing composer's quick-action cards already use
 * (pending-direct-action.ts).
 */
export const NAV_DIRECT_ACTIONS: Record<string, DirectQuickAction> = {
	sessions: { toolType: "tool-sessions_history" },
	insights: { toolType: "tool-insights_get" },
};

export function triggerMainNavAction(router: { push: (href: string) => void }, key: string): void {
	const action = NAV_DIRECT_ACTIONS[key];
	if (!action) return;
	// Covers both cases: already on `/you` (the event's the only thing that
	// fires — `push` to the current URL is a no-op) and arriving from
	// elsewhere (the stash is what `/you`'s mount effect picks up; nothing
	// is listening for the event yet).
	dispatchMainNavAction(action);
	// No `newTopic`, unlike the `/` landing cards: a nav click is a lookup
	// inside the conversation already in progress, not a fresh start.
	stashPendingDirectAction(action);
	router.push("/you");
}
