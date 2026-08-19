"use client";

import {
	readToolOutput,
	SessionWrapUp,
	toolNameFromPart,
	type ChatCardProps,
} from "@repo/ui/chat-cards";

export type SessionReferenceOutput = {
	techniqueName?: string | null;
	outcomeSummary?: string | null;
	/** `/sessions/{slug}` — where "View session" goes. */
	url?: string | null;
};

/**
 * The durable pointer left in the *main* thread when a technique session
 * finishes elsewhere (#124): `tool-session_reference`, always synthetic —
 * `packages/db`'s `appendSessionCompletionNotice` persists it the moment
 * `session_complete` closes the session (so it survives a reload and lets
 * the user scroll back to find it), and `chat-client.tsx` inserts the same
 * shape locally so it shows up without waiting on one. Never a real AI SDK
 * tool call, so there's no pending/failed state to draw — same reasoning as
 * `upgrade-required-card.tsx`.
 *
 * Reuses `SessionWrapUp` (the card the session's own transcript ends on)
 * rather than duplicating its layout — only the link differs: "View
 * session" pointing forward at the thread, not "Back to main thread"
 * pointing at where you already are.
 */
export function SessionReferenceCard({ part }: ChatCardProps) {
	const { output } = readToolOutput<SessionReferenceOutput>(part);

	return (
		<SessionWrapUp
			techniqueName={output?.techniqueName}
			outcomeSummary={output?.outcomeSummary}
			backHref={output?.url ?? null}
			linkLabel="View session"
			tool={toolNameFromPart(part)}
			component="SessionReferenceCard"
		/>
	);
}
