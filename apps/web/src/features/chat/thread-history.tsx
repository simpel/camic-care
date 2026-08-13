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
import { IDLE_LIMIT_MS } from "@/lib/visit-session";

/** What a surface has to say about a thread's stored scrollback (#102).
 * Present at all = there is a thread behind whatever is on screen; the
 * transcript itself is never rendered up front. */
export type ChatHistory = {
	/** The newest persisted message at render time. The first page walks back
	 * from it *inclusively* (nothing has drawn it yet); null means the thread
	 * is empty, so there's nothing to offer. Omit it to just take the newest
	 * page, which is what the session sheet does on a resume. */
	anchorId?: string | null;
	/** Load the first page straight away instead of waiting for the button —
	 * a resumed session opens on what the user already did in it. */
	auto?: boolean;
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
	scrollRef: RefObject<HTMLElement | null>,
	bottomRef: RefObject<HTMLDivElement | null>
) {
	const [older, setOlder] = useState<UIMessage[]>([]);
	const [loading, setLoading] = useState(false);
	const [hasMore, setHasMore] = useState(Boolean(threadId && history));
	const [started, setStarted] = useState(false);
	// The next page's cursor, and whether it includes the cursor message
	// itself (only the first page does — see ChatHistory.anchorId).
	const cursor = useRef<{ before?: string; inclusive: boolean }>({
		before: history?.anchorId ?? undefined,
		inclusive: true,
	});
	const inFlight = useRef(false);
	// Captured before a page is prepended, applied once the DOM has it.
	const heightBefore = useRef<number | null>(null);
	// An auto-loaded first page is the transcript the user came back to, so
	// it lands at the bottom (the latest exchange) rather than holding the
	// position of an empty screen.
	const jumpToBottom = useRef(false);
	const startedRef = useRef(false);
	const autoRef = useRef(history?.auto === true);

	const loadMore = useCallback(async () => {
		if (!threadId || inFlight.current) return;
		const firstAutoPage = autoRef.current && !startedRef.current;
		inFlight.current = true;
		startedRef.current = true;
		setLoading(true);
		setStarted(true);
		try {
			const params = new URLSearchParams({ threadId });
			if (cursor.current.before) params.set("before", cursor.current.before);
			if (cursor.current.inclusive) params.set("inclusive", "1");
			const res = await fetch(`/api/chat/history?${params.toString()}`);
			if (!res.ok) throw new Error(`history request failed: ${res.status}`);
			const page = (await res.json()) as HistoryPage;

			if (firstAutoPage) {
				jumpToBottom.current = true;
			} else {
				heightBefore.current = scrollHeightOf(scrollRef.current);
			}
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
		if (jumpToBottom.current) {
			jumpToBottom.current = false;
			heightBefore.current = null;
			bottomRef.current?.scrollIntoView({ block: "end" });
			return;
		}
		if (heightBefore.current === null) return;
		const grew = scrollHeightOf(scrollRef.current) - heightBefore.current;
		heightBefore.current = null;
		scrollBySelfOrWindow(scrollRef.current, grew);
	}, [older, scrollRef, bottomRef]);

	const auto = history?.auto === true;
	useEffect(() => {
		if (!auto || startedRef.current) return;
		void loadMore();
	}, [auto, loadMore]);

	return { older, loading, hasMore, started, loadMore };
}

function createdAtOf(message: UIMessage): number | null {
	const value = (message.metadata as { createdAt?: string | Date } | undefined)?.createdAt;
	if (!value) return null;
	const time = new Date(value).getTime();
	return Number.isNaN(time) ? null : time;
}

/**
 * Ids of messages that open a new visit: a gap of `IDLE_LIMIT_MS` or more
 * since the previous message's `createdAt` — the same idle rule
 * `getCurrentVisitMessages` uses server-side to decide what counts as "this
 * visit" (`@/lib/visit-session`'s comment on why the constant is duplicated
 * rather than shared). Only messages carrying a `createdAt` in `metadata`
 * (loaded scrollback, not a message still live in this render) can be
 * checked — a live turn simply never opens a gap, since nothing before it in
 * the array was idle long enough to have lapsed.
 */
export function visitStartIdsIn(messages: UIMessage[]): Set<string> {
	const ids = new Set<string>();
	let prev: number | null = null;
	for (const message of messages) {
		const at = createdAtOf(message);
		if (at !== null) {
			if (prev !== null && at - prev >= IDLE_LIMIT_MS) ids.add(message.id);
			prev = at;
		}
	}
	return ids;
}

/** The seam between two visits in a scrolled-back transcript — a plain
 * marker, not interactive, so it reads as a timestamp on the thread rather
 * than a UI control. */
export function VisitDivider() {
	return (
		<div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
			<Separator className="flex-1" />
			<span>New visit</span>
			<Separator className="flex-1" />
		</div>
	);
}

/**
 * Ids of messages that open a new topic (topic-shift detection, see
 * packages/ai/src/chat/execute.ts) — unlike `visitStartIdsIn`, this is a
 * real persisted fact rather than a computed gap, so it checks
 * `metadata.topicShift` directly. `metadata.isNewTopicEntry` also counts:
 * that's the hard-signal case set client-side at send time (the homepage
 * composer's fresh-visit flow, chat-client.tsx's autoSendPendingMessage
 * effect) — known immediately, before the server's `x-topic-shift` response
 * header round trip has a chance to land, so the divider doesn't have to
 * wait on anything for that case.
 */
export function topicShiftIdsIn(messages: UIMessage[]): Set<string> {
	const ids = new Set<string>();
	for (const message of messages) {
		const metadata = message.metadata as
			| { topicShift?: boolean; isNewTopicEntry?: boolean }
			| undefined;
		if (metadata?.topicShift || metadata?.isNewTopicEntry) ids.add(message.id);
	}
	return ids;
}

/** Same shape as VisitDivider, for a real topic boundary rather than a
 * computed idle gap — more specific/informative, so callers show this
 * instead of VisitDivider where a message would open both. */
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
				<span className="text-xs italic text-muted-foreground">That's the start of this thread.</span>
			)}
		</div>
	);
}
