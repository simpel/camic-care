"use client";

import { useRef } from "react";
import {
	useThreadHistory,
	HistoryTop,
	TopicShiftDivider,
	VisitDivider,
	topicShiftIdsIn,
	visitStartIdsIn,
} from "./thread-history";
import { ChatMessageRow, pickedChoicesIn } from "./message-row";

/**
 * `/history`'s read-only full scrollback (#118 follow-up): the same
 * lazy-paginated, infinite-scroll-up loading `ChatClient` uses for a
 * resumed session, minus everything that makes it live — no `useChat`, no
 * composer, nothing here is ever interactive. Loads its first page
 * immediately (`auto: true`) and lands on the newest message, exactly like
 * opening a resumed session sheet.
 */
export function ThreadHistoryView({
	threadId,
	anchorId,
}: {
	threadId: string;
	anchorId: string | null;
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
	const visitStartIds = visitStartIdsIn(older);
	const topicShiftIds = topicShiftIdsIn(older);
	const pickedChoices = pickedChoicesIn(older);

	return (
		<div ref={pageRef} className="flex flex-col gap-4 py-8">
			<HistoryTop loading={loading} hasMore={hasMore} started={started} onLoad={loadMore} />
			{older.map((message) => (
				<div key={message.id} className="flex flex-col gap-4">
					{topicShiftIds.has(message.id) ? (
						<TopicShiftDivider />
					) : (
						visitStartIds.has(message.id) && <VisitDivider />
					)}
					<ChatMessageRow
						message={message}
						interactive={false}
						pickedChoices={pickedChoices}
						onSelectOption={() => {}}
						onDirectMessage={() => {}}
						onOpenSession={() => {}}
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
