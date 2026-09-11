"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import { useStickToBottom } from "use-stick-to-bottom";
import type { PromptInputMessage } from "@repo/ui/components/ai-elements/prompt-input";
import {
	useThreadHistory,
	type ChatHistory,
} from "./thread-history";
import { pickedChoicesIn } from "./message-row";
import { useChatErrors } from "./use-chat-errors";
import { useTopicManagement } from "./use-topic-management";
import { useChatActions } from "./use-chat-actions";
import { useChatHandoffs } from "./use-chat-handoffs";
import { ChatTranscript } from "./chat-transcript";
import { ChatComposer } from "./chat-composer";

const INPUT_PLACEHOLDERS = [
	"Check in on how you're feeling...",
	"Tell me what's on your mind...",
	"Describe what you're experiencing...",
	"What would help right now?",
	"Share your thoughts...",
];

const DEFAULT_PLACEHOLDER = INPUT_PLACEHOLDERS[0] ?? "";

function getRandomPlaceholder() {
	return INPUT_PLACEHOLDERS[Math.floor(Math.random() * INPUT_PLACEHOLDERS.length)] ?? DEFAULT_PLACEHOLDER;
}

export function ChatClient({
	threadId,
	initialMessages,
	initialInput,
	autoSendInitialInput = false,
	basePath = "/sessions",
	skipUrlRewrite = false,
	history,
	autoSendPendingMessage = false,
	trackVisit = false,
}: {
	threadId?: string;
	initialMessages: UIMessage[];
	/** Prefills the composer (e.g. from a technique's "Start session" entry
	 * point) — editable, not auto-sent, so the user still chooses when and
	 * what to send first (unless `autoSendInitialInput` is true). */
	initialInput?: string;
	/** If true, the `autoSendInitialInput` is sent automatically on mount instead of
	 * just prefilling the composer. Used when the surface wants the model to
	 * initiate the conversation immediately. */
	autoSendInitialInput?: boolean;
	/** Permalink prefix a brand-new chat's URL is soft-navigated to once the
	 * server assigns a thread id + slug (see the effect below). Ignored when
	 * `skipUrlRewrite` is set. */
	basePath?: string;
	/** Skips the URL-rewrite-to-permalink effect entirely — for `/you`,
	 * which has exactly one thread per user and never needs a slug in the
	 * address bar. */
	skipUrlRewrite?: boolean;
	/** Stored scrollback for `threadId`, loaded on demand rather than
	 * rendered up front (#102) — see ChatHistory. Omit it for a surface that
	 * already renders the whole transcript itself (the permalink page). */
	history?: ChatHistory;
	/** On mount, check `sessionStorage` for a message the landing page's
	 * composer stashed before this surface was reached (via sign-in, or a
	 * plain client navigation from `/`) — and, unlike `initialInput`, send it
	 * immediately rather than just prefilling the composer, since it's a
	 * message the user already committed to sending once. A no-op when
	 * nothing is stashed, which is the common case. */
	autoSendPendingMessage?: boolean;
	/** Keeps the visit's idle-timer cookie fresh on every sent message (see
	 * `@/lib/visit-session`) — `/you` passes this so `/`'s "is this an
	 * ongoing visit" redirect check stays accurate. */
	trackVisit?: boolean;
}) {
	const [input, setInput] = useState(autoSendInitialInput ? "" : (initialInput ?? ""));
	const [placeholder, setPlaceholder] = useState(DEFAULT_PLACEHOLDER);
	useEffect(() => {
		setPlaceholder(getRandomPlaceholder());
	}, []);

	const currentThreadId = useRef(threadId);
	const bottomRef = useRef<HTMLDivElement>(null);
	// Owns the actual scrollable element and the auto-stick-to-bottom
	// behavior (Conversation/ConversationContent below) — `scrollRef` is the
	// same node `useThreadHistory` reads/adjusts when prepending older pages,
	// so history-loading and the library's own follow behavior share one
	// source of truth instead of fighting over two.
	const stickToBottom = useStickToBottom({ initial: "smooth", resize: "smooth" });
	const { scrollRef: transcriptRef } = stickToBottom;

	// Stored scrollback, if this surface offers any: the session sheet on a
	// resume, and `/you` for anything above the deterministic newest page it
	// renders inline. `/history` renders its own read-only view instead.
	const {
		older,
		loading: loadingHistory,
		hasMore: hasMoreHistory,
		started: historyStarted,
		loadMore: loadHistory,
	} = useThreadHistory(threadId, history, transcriptRef, bottomRef);

	const [transport] = useState(
		() =>
			new DefaultChatTransport({
				api: "/api/chat",
				// Send only the newest message — the server is the source of
				// truth for history (loaded fresh from the DB on every turn),
				// per the AI SDK's recommended persistence pattern. Keeps
				// requests small and means a locally-stale/interrupted message
				// (e.g. a live reasoning part orphaned by a dropped stream)
				// can never poison a later turn.
				prepareSendMessagesRequest: ({ messages }) => ({
					body: { threadId: currentThreadId.current, message: messages.at(-1) },
				}),
			})
	);

	const { messages, setMessages, sendMessage, status, error, regenerate, clearError } = useChat({
		transport,
		messages: initialMessages,
	});

	const isBusy = status === "submitted" || status === "streaming";
	// "submitted" covers the gap between sending and the first streamed
	// chunk arriving — there's no message content to render yet, so show a
	// dedicated thinking indicator instead of an empty stretch of silence.
	const isThinking = status === "submitted";

	const userTurnCount = messages.reduce((n, m) => (m.role === "user" ? n + 1 : n), 0);
	const pathname = usePathname();

	const { genericError } = useChatErrors({
		error,
		clearError,
		setMessages,
		pathname,
		messages,
	});

	const {
		commitVisit,
		selectOption,
		sendDirectMessage,
		directActionPending,
		runDirectAction,
		runQuickAction,
		startSession,
		dismissOffer,
		submitDistress,
		activeSkillSlug,
		awaitingChoice,
		lastWasTruncated,
	} = useChatActions({
		messages,
		setMessages,
		sendMessage,
		isBusy,
		trackVisit,
	});

	const { topicProposed, confirmNewTopic, declineNewTopic, topicShiftIds } = useTopicManagement({
		messages,
		setMessages,
		status,
		currentThreadId,
		older,
		userTurnCount,
	});

	useChatHandoffs({
		messages,
		setMessages,
		sendMessage,
		isBusy,
		currentThreadId,
		basePath,
		skipUrlRewrite,
		autoSendPendingMessage,
		autoSendInitialInput,
		initialInput,
		commitVisit,
		runDirectAction,
	});

	// Which present_choices sets have already been answered (message-row.tsx
	// draws those as a picked state rather than a live offer). Computed over
	// the whole visible transcript, scrollback included, so the pair is never
	// split across the two lists rendered below.
	//
	// Memoized on the two lengths rather than on the arrays themselves,
	// because the arrays get a new identity on every streamed token while the
	// answer set cannot possibly have changed. A set is only ever *closed* by a
	// user message arriving (see `pickedChoicesIn`: it pairs an open offer with
	// the next user turn), and a user message arriving is exactly what moves
	// `messages.length` — tokens landing on the assistant message in flight
	// never do. Keeping the arrays out of the dependency list is what gives
	// this a stable identity across a stream, which is what lets the memoized
	// rows below actually skip.
	const pickedChoices = useMemo(
		() => pickedChoicesIn([...older, ...messages]),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[older.length, messages.length]
	);

	function handlePromptSubmit(message: PromptInputMessage) {
		const text = message.text.trim();
		if (!text || isBusy) return;
		setInput("");
		commitVisit();
		sendMessage({ text });
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<ChatTranscript
				instance={stickToBottom}
				threadId={threadId}
				history={history}
				loadingHistory={loadingHistory}
				hasMoreHistory={hasMoreHistory}
				historyStarted={historyStarted}
				loadHistory={loadHistory}
				older={older}
				messages={messages}
				topicShiftIds={topicShiftIds}
				pickedChoices={pickedChoices}
				isBusy={isBusy}
				isThinking={isThinking}
				lastWasTruncated={lastWasTruncated}
				topicProposed={topicProposed}
				currentThreadId={currentThreadId.current}
				confirmNewTopic={confirmNewTopic}
				declineNewTopic={declineNewTopic}
				selectOption={selectOption}
				sendDirectMessage={sendDirectMessage}
				startSession={startSession}
				dismissOffer={dismissOffer}
				submitDistress={submitDistress}
				bottomRef={bottomRef}
			/>

			<ChatComposer
				input={input}
				setInput={setInput}
				placeholder={placeholder}
				isBusy={isBusy}
				awaitingChoice={awaitingChoice}
				directActionPending={directActionPending}
				status={status}
				genericError={genericError}
				clearError={clearError}
				regenerate={regenerate}
				activeSkillSlug={activeSkillSlug}
				onSendMessage={sendMessage}
				onPromptSubmit={handlePromptSubmit}
				onQuickAction={runQuickAction}
			/>
		</div>
	);
}
