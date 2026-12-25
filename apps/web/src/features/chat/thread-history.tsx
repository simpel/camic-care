"use client";

import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type RefObject,
} from "react";
import type { UIMessage } from "ai";
import { Loader2 } from "lucide-react";
import { Shimmer } from "@repo/ui/components/shimmer";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Separator } from "@repo/ui/shadcn/components/ui/separator";
import { toast } from "sonner";

/** The stored messages above whatever is on screen. */
export type ChatHistory = {
	/** The message the first page walks back from. */
	anchorId: string;
	/** Whether that page includes the anchor itself: true when it isn't on
	 * screen yet, false when it is the oldest one that is. */
	inclusive: boolean;
};

type HistoryPage = {
	messages: { id: string; role: string; parts: unknown; createdAt: string; topicShift: boolean }[];
	nextCursor: string | null;
	hasMore: boolean;
};

/** The element that actually scrolls. The transcript container is
 * `overflow-y-auto`, but on a short page the document is the scroller
 * instead — prepending history has to compensate on whichever one it is, or
 * the view jumps to a message the user wasn't reading. */
function scrollHeightOf(el: HTMLElement | null): number {
	if (el && el.scrollHeight > el.clientHeight + 1) return el.scrollHeight;
	return document.documentElement.scrollHeight;
}

function scrollBySelfOrWindow(el: HTMLElement | null, delta: number) {
	if (delta === 0) return;
	if (el && el.scrollHeight > el.clientHeight + 1) {
		el.scrollTop += delta;
		return;
	}
	window.scrollBy(0, delta);
}

/**
 * Lazily pages a thread's stored messages in, oldest-direction (#102). The
 * loaded pages live outside `useChat`'s own `messages`: history is read-only
 * scrollback, and folding it into the hook's state would put it back in
 * play as conversation the client could resend.
 */
export function useThreadHistory(
	threadId: string | undefined,
	history: ChatHistory | undefined,
	scrollRef: RefObject<HTMLElement | null>
) {
	const [older, setOlder] = useState<UIMessage[]>([]);
	const [loading, setLoading] = useState(false);
	const [hasMore, setHasMore] = useState(Boolean(threadId && history));
	const [started, setStarted] = useState(false);
	// The next page's cursor, and whether it includes the cursor message
	// itself (only the first page does — see ChatHistory.anchorId).
	const cursor = useRef<{ before?: string; inclusive: boolean }>({
		before: history?.anchorId,
		inclusive: history?.inclusive ?? true,
	});
	const inFlight = useRef(false);
	// Captured before a page is prepended, applied once the DOM has it.
	const heightBefore = useRef<number | null>(null);

	const loadMore = useCallback(async () => {
		if (!threadId || inFlight.current) return;
		inFlight.current = true;
		setLoading(true);
		setStarted(true);
		try {
			const params = new URLSearchParams({ threadId });
			if (cursor.current.before) params.set("before", cursor.current.before);
			if (cursor.current.inclusive) params.set("inclusive", "1");
			const res = await fetch(`/api/chat/history?${params.toString()}`);
			if (!res.ok) throw new Error(`history request failed: ${res.status}`);
			const page = (await res.json()) as HistoryPage;

			heightBefore.current = scrollHeightOf(scrollRef.current);
			setOlder((current) => [
				...page.messages.map((m) => ({
					id: m.id,
					role: m.role as UIMessage["role"],
					parts: m.parts as UIMessage["parts"],
					metadata: { createdAt: m.createdAt, topicShift: m.topicShift } as UIMessage["metadata"],
				})),
				...current,
			]);
			cursor.current = { before: page.nextCursor ?? undefined, inclusive: false };
			setHasMore(page.hasMore && page.nextCursor !== null);
		} catch (err) {
			console.error("[chat] failed to load earlier messages", err);
			toast.error("Couldn't load earlier messages");
		} finally {
			inFlight.current = false;
			setLoading(false);
		}
	}, [threadId, scrollRef]);

	// Keep the reading position put: the page just grew upwards, so scroll
	// down by exactly how much it grew.
	useLayoutEffect(() => {
		if (heightBefore.current === null) return;
		const grew = scrollHeightOf(scrollRef.current) - heightBefore.current;
		heightBefore.current = null;
		scrollBySelfOrWindow(scrollRef.current, grew);
	}, [older, scrollRef]);

	return { older, loading, hasMore, started, loadMore };
}

/** Messages that open a new topic: marked by the server when someone starts over
 * or confirms one, never derived from elapsed time. */
export function topicShiftIdsIn(messages: UIMessage[]): Set<string> {
	const ids = new Set<string>();
	for (const message of messages) {
		if ((message.metadata as { topicShift?: boolean } | undefined)?.topicShift) ids.add(message.id);
	}
	return ids;
}

/** The one seam the transcript still draws: a real topic boundary, always
 * something the user created on purpose. */
export function TopicShiftDivider() {
	return (
		<div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
			<Separator className="flex-1" />
			<span>New topic</span>
			<Separator className="flex-1" />
		</div>
	);
}

/**
 * The top of the transcript once history is in play: the one-tap entry into
 * the thread behind an ephemeral greeting, and — once tapped — the sentinel
 * that keeps pulling the next page in as the user scrolls up.
 */
export function HistoryTop({
	loading,
	hasMore,
	started,
	onLoad,
}: {
	loading: boolean;
	hasMore: boolean;
	started: boolean;
	onLoad: () => void;
}) {
	const sentinelRef = useRef<HTMLDivElement>(null);
	// One page per time the sentinel comes into view. Prepending a page
	// normally pushes it back off screen, but on a surface too short to
	// scroll it would stay visible — and an always-visible sentinel would
	// pull the entire thread in one page at a time.
	const armed = useRef(true);

	// Only after the first deliberate tap: before that, the whole point is
	// that arriving at the thread doesn't drag the past in with it.
	useEffect(() => {
		const el = sentinelRef.current;
		if (!el || !started || !hasMore) return;
		const observer = new IntersectionObserver((entries) => {
			const entry = entries.at(-1);
			if (!entry) return;
			if (!entry.isIntersecting) {
				armed.current = true;
				return;
			}
			if (!armed.current) return;
			armed.current = false;
			onLoad();
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [started, hasMore, onLoad]);

	if (!started) {
		return (
			<div className="flex justify-center py-1">
				<Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onLoad}>
					{loading && <Loader2 className="animate-spin" />}
					Show earlier messages
				</Button>
			</div>
		);
	}

	return (
		<div className="flex justify-center py-1" ref={sentinelRef}>
			{loading ? (
				<Shimmer as="span" className="text-xs italic text-muted-foreground" duration={1.2}>
					Loading earlier messages…
				</Shimmer>
			) : hasMore ? (
				<Button type="button" variant="ghost" size="sm" onClick={onLoad}>
					Show earlier messages
				</Button>
			) : (
				<span className="text-xs italic text-muted-foreground">That&rsquo;s the start of this thread.</span>
			)}
		</div>
	);
}
