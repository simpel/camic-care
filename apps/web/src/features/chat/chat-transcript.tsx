import { useCallback, type RefObject } from "react";
import type { UIMessage } from "ai";
import type { useStickToBottom } from "use-stick-to-bottom";
import {
	Conversation,
	ConversationContent,
	ConversationScrollButton,
} from "@repo/ui/components/ai-elements/conversation";
import {
	HistoryTop,
	TopicShiftDivider,
	type ChatHistory,
} from "./thread-history";
import {
	ChatMessageRow,
	ThinkingIndicator,
	TruncatedNotice,
	type DistressSubmission,
} from "./message-row";
import { NewTopicPrompt } from "./new-topic-prompt";
import type { SessionStartRequest } from "@repo/ui/chat-cards";

export interface ChatTranscriptProps {
	instance: ReturnType<typeof useStickToBottom>;
	threadId?: string;
	history?: ChatHistory;
	loadingHistory: boolean;
	hasMoreHistory: boolean;
	historyStarted: boolean;
	loadHistory: () => Promise<void>;
	older: UIMessage[];
	messages: UIMessage[];
	topicShiftIds: Set<string>;
	pickedChoices: ReadonlyMap<string, string>;
	isBusy: boolean;
	isThinking: boolean;
	lastWasTruncated: boolean;
	topicProposed: boolean;
	currentThreadId?: string;
	confirmNewTopic: () => Promise<boolean>;
	declineNewTopic: () => void;
	selectOption: (option: string) => void;
	sendDirectMessage: (text: string) => void;
	startSession: (request: SessionStartRequest) => void;
	dismissOffer: (offerId: string) => void;
	submitDistress: (submission: DistressSubmission) => Promise<void>;
	bottomRef: RefObject<HTMLDivElement | null>;
}

export function ChatTranscript({
	instance,
	threadId,
	history,
	loadingHistory,
	hasMoreHistory,
	historyStarted,
	loadHistory,
	older,
	messages,
	topicShiftIds,
	pickedChoices,
	isBusy,
	isThinking,
	lastWasTruncated,
	topicProposed,
	currentThreadId,
	confirmNewTopic,
	declineNewTopic,
	selectOption,
	sendDirectMessage,
	startSession,
	dismissOffer,
	submitDistress,
	bottomRef,
}: ChatTranscriptProps) {
	// Hoisted out of the two `.map` bodies below: an arrow declared inline
	// there is a new function per row per render, which would invalidate every
	// memoized `ChatMessageRow` on every streamed token and undo the point of
	// memoizing them. Unlike the other handlers it closes over nothing, so a
	// plain empty-dependency `useCallback` is enough.
	const openSession = useCallback((session: { url?: string | null }) => {
		if (session.url) window.location.href = session.url;
	}, []);

	return (
		<Conversation instance={instance} className="flex-1 min-h-0">
			{/* pt-16: one-time gap before the first message, matching
			    SiteHeader's own h-16 — the same everywhere ChatClient is hosted,
			    whether that's directly under the fixed SiteHeader (/you) or
			    below a Dialog's own in-flow header (the session sheet,
			    /sessions/{slug}), so the thread always behaves the same
			    regardless of host. Conversation itself (the non-scrolling
			    container) reserves no space of its own — the scrollable box
			    always runs full height, and this padding is what lets the
			    transcript scroll under whatever's above it. */}
			<ConversationContent className="gap-4 pt-16 pb-8 container-narrow mx-auto">
				{history && threadId && (
					<HistoryTop
						loading={loadingHistory}
						hasMore={hasMoreHistory}
						started={historyStarted}
						onLoad={loadHistory}
					/>
				)}
				{/* Real scrollback, above whatever this surface opened on. Never
				    interactive: an offer made three days ago isn't live now. */}
				{older.map((message) => (
					<div key={message.id} className="flex flex-col gap-4">
						{topicShiftIds.has(message.id) && <TopicShiftDivider />}
						<ChatMessageRow
							message={message}
							interactive={false}
							pickedChoices={pickedChoices}
							onSelectOption={selectOption}
							onDirectMessage={sendDirectMessage}
							onOpenSession={openSession}
						/>
					</div>
				))}

				{messages.map((message) => (
					<div key={message.id} className="flex flex-col gap-4">
						{topicShiftIds.has(message.id) && <TopicShiftDivider />}
						<ChatMessageRow
							message={message}
							interactive={!isBusy && message.id === messages.at(-1)?.id}
							pickedChoices={pickedChoices}
							onSelectOption={selectOption}
							onDirectMessage={sendDirectMessage}
							onOpenSession={openSession}
							// Only this list, not `older` above: starting a session
							// is a real write now, and it carries the context the
							// card was written with — so a card paged in from days
							// ago would open a session grounded in a conversation
							// that has since moved on. Reopening a session that
							// already exists stays available up there
							// (`onOpenSession`), since that's a link, not a write.
							onStartSession={startSession}
							sessionStartPending={isBusy}
							onDismissOffer={dismissOffer}
							onSubmitDistress={submitDistress}
						/>
					</div>
				))}
				{topicProposed && !isBusy && currentThreadId && (
					<NewTopicPrompt onConfirm={confirmNewTopic} onDismiss={declineNewTopic} />
				)}
				{lastWasTruncated && (
					<TruncatedNotice onContinue={() => selectOption("Continue.")} disabled={isBusy} />
				)}
				{isThinking && <ThinkingIndicator />}
				<div ref={bottomRef} />
			</ConversationContent>
			<ConversationScrollButton />
		</Conversation>
	);
}
