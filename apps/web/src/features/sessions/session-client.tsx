"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bug } from "lucide-react";
import { useStickToBottom } from "use-stick-to-bottom";
import { SessionWrapUp } from "@repo/ui/chat-cards";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ChatComposer } from "@/src/features/chat/chat-composer";
import { ConversationShell } from "@/src/features/chat/conversation-shell";
import {
	repliesByMessage,
	ThinkingIndicator,
	toolOutput,
	TruncatedNotice,
} from "@/src/features/chat/message-parts";
import { HistoryTop, useThreadHistory } from "@/src/features/chat/thread-history";
import { useConversation } from "@/src/features/chat/use-conversation";
import { EndSessionDialog } from "./end-session-dialog";
import { copySessionDebugToClipboard } from "./session-debug";
import { SessionMessage } from "./session-message";
import { closingRatingAnswered } from "./session-replies";
import { SessionTechniqueChips, SessionTechniqueStrip } from "./session-technique";
import type { SessionView } from "./types";

export type FinishedSession = {
	sessionId: string;
	techniqueName: string | null;
	outcomeSummary: string | null;
};

/** The summary is written just after the session closes. A few looks, then it
 * is left for the next visit. */
const SUMMARY_CHECKS = 5;
const SUMMARY_CHECK_MS = 2_000;

/**
 * A practice session, the same on its own page and in the panel over the main
 * chat: the conversation, its exercises and ratings, and the wrap-up it ends on.
 */
export function SessionClient({
	session,
	variant,
	onFinished,
}: {
	session: SessionView;
	variant: "page" | "panel";
	/** Called when it ends, and again if the summary arrives after that. */
	onFinished?: (finished: FinishedSession) => void;
}) {
	const { id, threadId, technique } = session;
	const [result, setResult] = useState(session);
	const [endedHere, setEndedHere] = useState(false);
	const [checking, setChecking] = useState(false);

	const conversation = useConversation({
		threadId: threadId ?? undefined,
		initialMessages: session.messages,
		retryKey: `/sessions/${id}`,
	});
	const { messages, send, busy, status } = conversation;

	const instance = useStickToBottom({ initial: "instant", resize: "smooth" });
	const firstId = session.messages[0]?.id;
	const { older, loading, hasMore, started, loadMore } = useThreadHistory(
		threadId ?? undefined,
		session.hasEarlier && firstId ? { anchorId: firstId, inclusive: false } : undefined,
		instance.scrollRef
	);

	const replies = useMemo(() => repliesByMessage([...older, ...messages]), [older, messages]);
	const wrappedUp = messages.some((message) =>
		message.parts.some(
			(part) =>
				part.type === "tool-session_complete" &&
				toolOutput<{ completed?: boolean }>(part)?.completed === true
		)
	);
	const finished = session.status === "completed" || wrappedUp || endedHere;
	const finishedNow = finished && session.status !== "completed" && !busy;

	const onFinishedRef = useRef(onFinished);
	useEffect(() => {
		onFinishedRef.current = onFinished;
	});

	useEffect(() => {
		if (!finishedNow) return;
		const abort = new AbortController();
		const techniqueName = technique?.name ?? null;
		onFinishedRef.current?.({ sessionId: id, techniqueName, outcomeSummary: null });
		setChecking(true);
		void (async () => {
			for (let check = 0; check < SUMMARY_CHECKS && !abort.signal.aborted; check++) {
				if (check > 0) await new Promise((resolve) => setTimeout(resolve, SUMMARY_CHECK_MS));
				try {
					const res = await fetch(`/api/sessions/${id}`, { signal: abort.signal });
					if (!res.ok) continue;
					const latest = (await res.json()) as SessionView;
					setResult(latest);
					if (latest.outcomeSummary) {
						onFinishedRef.current?.({
							sessionId: id,
							techniqueName,
							outcomeSummary: latest.outcomeSummary,
						});
						break;
					}
				} catch {
					// Offline or closed. The wrap-up stands without a summary.
				}
			}
			if (!abort.signal.aborted) setChecking(false);
		})();
		return () => abort.abort();
	}, [finishedNow, id, technique?.name]);

	const lastId = messages.at(-1)?.id;
	const thinking = status === "submitted" || (busy && messages.at(-1)?.role === "user");
	const all = [...older, ...messages];
	const HeadingTag = variant === "page" ? "h1" : "h2";

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<header className="border-b-2 border-border">
				<div
					className={`mx-auto flex w-full container-narrow flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 ${variant === "panel" ? "pr-14" : ""}`}
				>
					<div className="flex min-w-0 flex-1 basis-64 flex-col gap-1.5">
						<HeadingTag className="truncate font-heading text-lg font-semibold">
							{technique?.name ?? "Practice session"}
						</HeadingTag>
						{technique && <SessionTechniqueChips technique={technique} />}
					</div>
					{process.env.NODE_ENV === "development" && (
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label="Copy debug data"
							onClick={() =>
								void copySessionDebugToClipboard({
									threadId,
									status,
									isBusy: busy,
									error: conversation.error?.message,
									outcome: finished ? { outcomeSummary: result.outcomeSummary } : null,
									technique,
									messages: all,
									url: window.location.href,
									timestamp: new Date().toISOString(),
									userAgent: navigator.userAgent,
								})
							}
						>
							<Bug />
						</Button>
					)}
					{variant === "panel" && (
						<Button
							variant="ghost"
							size="sm"
							render={<Link href={`/sessions/${id}`} />}
							nativeButton={false}
						>
							Open full page
						</Button>
					)}
					{!finished && (
						<EndSessionDialog
							sessionId={id}
							askRating={!session.post && !closingRatingAnswered(all, replies)}
							disabled={busy}
							onEnded={() => setEndedHere(true)}
						/>
					)}
				</div>
			</header>

			<ConversationShell
				instance={instance}
				className="pt-6"
				error={finished ? null : conversation.error}
				onRetry={conversation.retry}
				footer={finished ? null : <ChatComposer onSend={send} status={status} placeholder="Write your answer…" />}
			>
				{technique && <SessionTechniqueStrip technique={technique} />}
				{session.hasEarlier && (
					<HistoryTop loading={loading} hasMore={hasMore} started={started} onLoad={loadMore} />
				)}
				{all.map((message) => (
					<SessionMessage
						key={message.id}
						message={message}
						live={!finished && !busy && message.id === lastId}
						reply={replies.get(message.id)}
						sessionId={id}
						threadId={threadId}
						send={send}
					/>
				))}
				{thinking && <ThinkingIndicator />}
				{conversation.truncated && !finished && (
					<TruncatedNotice disabled={busy} onContinue={() => send("Please continue.")} />
				)}
				{finished && !busy && (
					<SessionWrapUp
						techniqueName={technique?.name}
						outcomeSummary={result.outcomeSummary}
						summaryPending={checking}
						before={result.pre?.distress}
						after={result.post?.distress}
						link={
							variant === "page"
								? technique
									? { href: `/techniques/${technique.slug}`, label: `More on ${technique.name}` }
									: { href: "/you", label: "Back to chat" }
								: null
						}
					/>
				)}
			</ConversationShell>
		</div>
	);
}
