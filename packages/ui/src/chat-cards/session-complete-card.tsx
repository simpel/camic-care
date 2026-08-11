"use client";

import { ChatCard, ChatCardPending, readToolOutput, type ChatCardProps } from "./chat-card";

type SessionCompleteOutput = {
	techniqueName?: string | null;
	title?: string | null;
	outcomeSummary?: string | null;
	mainThreadUrl?: string | null;
	error?: string;
};

/**
 * The wrap-up shown when a session ends (#117) — the same treatment whether
 * the model closed it with `session_complete` or the user hit End session,
 * which is why the presentational half lives here on its own: the tool card
 * below renders it from tool output, and `chat-client.tsx`'s session sheet
 * renders it from the server action's result.
 *
 * `outcomeSummary` is null for a manual end with nothing recorded, which is a
 * normal state rather than a failure — the card then says the session was
 * ended instead of inventing an outcome the model never wrote.
 */
export function SessionWrapUp({
	techniqueName,
	outcomeSummary,
	backHref = "/",
	linkLabel = "Back to main thread",
}: {
	techniqueName?: string | null;
	outcomeSummary?: string | null;
	/** Where the footer link points. The sheet passes nothing and closes
	 * itself instead — it's already sitting on top of the main thread. */
	backHref?: string | null;
	/** Label for the footer link — "Back to main thread" everywhere this card
	 * renders inside the session itself, "View session" when
	 * session-reference-card.tsx reuses this same presentation for the
	 * pointer left in the *main* thread (#124), where "back" would be wrong
	 * (you're already there). */
	linkLabel?: string;
}) {
	return (
		<ChatCard>
			<ChatCard.Header
				title={techniqueName ? `${techniqueName} session complete` : "Session complete"}
			/>
			{outcomeSummary ? (
				<ChatCard.Body>
					<p className="text-balance">{outcomeSummary}</p>
				</ChatCard.Body>
			) : (
				<ChatCard.Empty>You ended this session. Nothing was recorded as its outcome.</ChatCard.Empty>
			)}
			{backHref ? <ChatCard.Footer href={backHref}>{linkLabel}</ChatCard.Footer> : null}
		</ChatCard>
	);
}

/** Renders `session_complete` (packages/ai/src/chat/tools.ts) inline, at the
 * end of the session it closed. */
export function SessionCompleteCard({ part }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<SessionCompleteOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Wrapping up this session…" />;
	// The tool answered with an error object (it couldn't write the row) —
	// the muted tool-status line already said so; don't draw a wrap-up for a
	// session that never closed.
	if (output?.error) return null;

	return (
		<SessionWrapUp
			techniqueName={output?.techniqueName}
			outcomeSummary={output?.outcomeSummary}
			backHref="/"
		/>
	);
}
