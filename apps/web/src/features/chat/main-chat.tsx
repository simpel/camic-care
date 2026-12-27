"use client";

import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UIMessage } from "ai";
import { useStickToBottom } from "use-stick-to-bottom";
import { consumePendingMessage } from "@/lib/pending-message";
import type { FinishedSession } from "@/src/features/sessions/session-client";
import { SessionPanel } from "@/src/features/sessions/session-panel";
import { useStartSession } from "@/src/features/sessions/use-start-session";
import { ChatComposer } from "./chat-composer";
import { ConversationShell } from "./conversation-shell";
import { MainMessage, ReplyText, type MainChatActions, type Offer } from "./main-message";
import {
	AssistantMessage,
	repliesByMessage,
	ThinkingIndicator,
	TruncatedNotice,
} from "./message-parts";
import { NewTopicPrompt } from "./new-topic-prompt";
import { HistoryTop, TopicShiftDivider, useThreadHistory, type ChatHistory } from "./thread-history";
import { useConversation } from "./use-conversation";
import { useTopicManagement } from "./use-topic-management";



/**
 * The main chat. A visit opens on something written for today, or on the
 * conversation someone just stepped away from, and older messages are a tap
 * away. It reports, talks and suggests; practice happens in the session panel,
 * or on the session's own page.
 */
export function MainChat({
	threadId,
	initialMessages,
	opening,
	history,
	initialInput,
}: {
	threadId: string | undefined;
	initialMessages: UIMessage[];
	/** Today's opening, still being written when the page arrives. */
	opening: { heading: string; text: Promise<string> } | null;
	history: ChatHistory | undefined;
	/** Text a link asked to have sent. */
	initialInput: string | undefined;
}) {
	// Whether the opening had reached the screen, so a message sent before it
	// did isn't stored as an answer to something they never saw.
	const openingSeen = useRef(false);
	const markOpeningSeen = useCallback(() => {
		openingSeen.current = true;
	}, []);

	const conversation = useConversation({
		threadId,
		initialMessages,
		answersOpening: (messages) =>
			openingSeen.current && messages.filter((m) => m.role === "user").length === 1,
		retryKey: "/you",
	});
	const { messages, setMessages, send, busy, status, threadIdRef } = conversation;

	const instance = useStickToBottom({ initial: "instant", resize: "smooth" });
	const { older, loading, hasMore, started, loadMore } = useThreadHistory(
		threadId,
		history,
		instance.scrollRef
	);
	const { topicProposed, confirmNewTopic, declineNewTopic, topicShiftIds } = useTopicManagement({
		messages,
		setMessages,
		status,
		currentThreadId: threadIdRef,
		older,
		userTurnCount: messages.filter((m) => m.role === "user").length,
	});

	// Sent once: what a link carried, or what was typed before signing in.
	const arrived = useRef(false);
	useEffect(() => {
		if (arrived.current) return;
		arrived.current = true;
		const text = initialInput?.trim() || consumePendingMessage();
		// A reload must not send it again.
		if (initialInput) window.history.replaceState(null, "", "/you");
		if (text) send(text);
	}, [initialInput, send]);

	const [panelId, setPanelId] = useState<string | null>(null);
	const { start, starting } = useStartSession(({ id }) => setPanelId(id));
	const actions: MainChatActions = {
		send,
		starting,
		startSession: (techniqueSlug) => void start({ techniqueSlug, origin: "main_chat" }),
		startOffer: ({ offerId, technique }: Offer) =>
			void start({ techniqueSlug: technique.slug, origin: "main_chat", offerId }),
		dismissOffer: ({ offerId }) => {
			// The card is already gone; there is nothing for them to retry.
			fetch("/api/chat/offers/dismiss", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ offerId }),
			}).catch((err) => console.error("[chat] failed to record the dismissal", err));
		},
	};

	// The server leaves this same note in the conversation. Under the same id,
	// so the summary arriving later replaces it instead of adding another.
	const noteFinished = useCallback(
		(finished: FinishedSession) => {
			const note = sessionNote(finished);
			setMessages((current) =>
				current.some((m) => m.id === note.id)
					? current.map((m) => (m.id === note.id ? note : m))
					: [...current, note]
			);
		},
		[setMessages]
	);

	const all = useMemo(() => [...older, ...messages], [older, messages]);
	const replies = useMemo(() => repliesByMessage(all), [all]);
	// A note about a finished session answers nothing, so the message before it
	// is still the one on the table.
	const lastId = messages.findLast((m) => !m.id.startsWith(SESSION_NOTE_PREFIX))?.id;
	const firstUserText = messages.find((m) => m.role === "user")?.parts;

	const draw = (message: UIMessage) => (
		<div key={message.id} className="flex flex-col gap-6">
			{topicShiftIds.has(message.id) && <TopicShiftDivider />}
			<MainMessage
				message={message}
				live={!busy && message.id === lastId}
				streaming={busy && message.id === lastId}
				reply={replies.get(message.id)}
				actions={actions}
			/>
		</div>
	);

	return (
		<>
			<ConversationShell
				instance={instance}
				// Clears the fixed site header, which the transcript scrolls under.
				className="pt-20"
				error={conversation.error}
				onRetry={conversation.retry}
				footer={<ChatComposer onSend={send} status={status} />}
			>
				{history && threadId && (
					<HistoryTop loading={loading} hasMore={hasMore} started={started} onLoad={loadMore} />
				)}
				{older.map(draw)}
				{opening && (
					<div className="flex flex-col gap-3">
						<h1 className="font-heading text-2xl font-semibold text-balance">{opening.heading}</h1>
						<Suspense fallback={<ThinkingIndicator label="Looking at how things have been…" />}>
							<Opening
								text={opening.text}
								live={!busy && messages.length === 0}
								reply={firstUserText?.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("")}
								actions={actions}
								onSeen={markOpeningSeen}
							/>
						</Suspense>
					</div>
				)}
				{messages.map(draw)}
				{topicProposed && (
					<NewTopicPrompt onConfirm={confirmNewTopic} onDismiss={declineNewTopic} />
				)}
				{busy && messages.at(-1)?.role === "user" && <ThinkingIndicator />}
				{conversation.truncated && (
					<TruncatedNotice disabled={busy} onContinue={() => send("Please continue.")} />
				)}
			</ConversationShell>
			<SessionPanel
				sessionId={panelId}
				onClose={() => setPanelId(null)}
				onFinished={noteFinished}
			/>
		</>
	);
}

function Opening({
	text,
	live,
	reply,
	actions: { send, startSession, starting },
	onSeen,
}: {
	text: Promise<string>;
	live: boolean;
	reply: string | undefined;
	actions: MainChatActions;
	onSeen: () => void;
}) {
	const program = use(text);
	useEffect(onSeen, [onSeen]);
	return (
		<AssistantMessage>
			<ReplyText
				text={program}
				streaming={false}
				context={{ live, reply, send, startSession, starting }}
			/>
		</AssistantMessage>
	);
}

const SESSION_NOTE_PREFIX = "session-note-";

function sessionNote({ sessionId, techniqueName, outcomeSummary }: FinishedSession): UIMessage {
	const output = { sessionId, techniqueName, outcomeSummary };
	return {
		id: `${SESSION_NOTE_PREFIX}${sessionId}`,
		role: "assistant",
		parts: [
			{
				type: "tool-session_reference",
				toolCallId: `${SESSION_NOTE_PREFIX}${sessionId}`,
				state: "output-available",
				input: {},
				output,
			},
		],
	} as UIMessage;
}
