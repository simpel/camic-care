"use client";

import { useRef } from "react";
import {
	useThreadHistory,
	HistoryTop,
	TopicShiftDivider,
	topicShiftIdsIn,
} from "./thread-history";
import { ChatMessageRow, pickedChoicesIn } from "./message-row";

/**
 * A read-only full scrollback: the same lazy-paginated, infinite-scroll-up
 * loading `ChatClient` uses for a resumed session, minus everything that
 * makes it live — no `useChat`, no composer, nothing here is ever
 * interactive. Loads its first page immediately (`auto: true`) and lands on
 * the newest message, exactly like opening a resumed session sheet.
 *
 * Now used only for a *completed* session (`session-detail-modal.tsx`), where
 * read-only is the point — a finished session can be read back but never
 * accidentally continued. The `/history` route this was built for is gone;
 * `/you` renders the main thread's own scrollback inline instead.
 */
export function ThreadHistoryView({
	threadId,
	anchorId,
	isSession = false,
}: {
	threadId: string;
	anchorId: string | null;
	/** Whether this is a session's scrollback — the one place the kickoff turn
	 * (session-kickoff.ts) appears, and so has to be hidden here too. Its only
	 * caller today is a completed session, but the default keeps a main-thread
	 * scrollback rendering every message it holds. */
	isSession?: boolean;
}) {
	const bottomRef = useRef<HTMLDivElement>(null);
	// Not an overflow-scrolling element on purpose — this is a plain page,
	// so the browser window itself is the scroller, and `useThreadHistory`
	// already falls back to `document.documentElement` for exactly that case.
	const pageRef = useRef<HTMLDivElement>(null);

	const { older, loading, hasMore, started, loadMore } = useThreadHistory(
		threadId,
		anchorId ? { anchorId, auto: true } : undefined,
		pageRef,
		bottomRef
	);
	const topicShiftIds = topicShiftIdsIn(older);
	const pickedChoices = pickedChoicesIn(older);

	return (
		<div ref={pageRef} className="flex flex-col gap-4 py-8">
			<HistoryTop loading={loading} hasMore={hasMore} started={started} onLoad={loadMore} />
			{older.map((message) => (
				<div key={message.id} className="flex flex-col gap-4">
					{topicShiftIds.has(message.id) && <TopicShiftDivider />}
					<ChatMessageRow
						message={message}
						interactive={false}
						pickedChoices={pickedChoices}
						onSelectOption={() => {}}
						onDirectMessage={() => {}}
						onOpenSession={() => {}}
						isSession={isSession}
					/>
				</div>
			))}
			{older.length === 0 && !loading && started && (
				<p className="text-center text-sm text-muted-foreground">Nothing here yet.</p>
			)}
			<div ref={bottomRef} />
		</div>
	);
}
