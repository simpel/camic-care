"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import { useStickToBottom } from "use-stick-to-bottom";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Conversation,
	ConversationContent,
	ConversationScrollButton,
} from "@repo/ui/components/ai-elements/conversation";
import {
	PromptInput,
	PromptInputBody,
	PromptInputButton,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	PromptInputTools,
	type PromptInputMessage,
} from "@repo/ui/components/ai-elements/prompt-input";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/shadcn/components/ui/sheet";
import { SessionWrapUp } from "@repo/ui/chat-cards";
import { toast } from "sonner";
import { APP_NAME } from "@/lib/app-name";
import { consumePendingMessage } from "@/lib/pending-message";
import { touchVisit } from "@/lib/visit-session";
import { completeSession } from "./session-actions";
import { QUICK_ACTIONS } from "./quick-action-cards";
import { ChatHistory, HistoryTop, useThreadHistory } from "./thread-history";
import {
	ChatMessageRow,
	sessionCompleteFrom,
	sessionStartFrom,
	sessionStartIdsIn,
	choiceFrom,
	choiceIdsIn,
	ThinkingIndicator,
	TruncatedNotice,
	type Choice,
	type SessionOutcome,
	type SessionStart,
} from "./message-row";

type ChatErrorInfo =
	| { kind: "usage_limit"; periodEnd: string | null }
	| { kind: "generic"; message: string };

function parseError(error: Error): ChatErrorInfo {
	try {
		const data = JSON.parse(error.message) as { error?: string; periodEnd?: string | null };
		if (data.error === "usage_limit") return { kind: "usage_limit", periodEnd: data.periodEnd ?? null };
	} catch {
		// Not a JSON error body (e.g. a network failure) — fall through.
	}
	return { kind: "generic", message: error.message || "Something went wrong." };
}

// The foreground half of present_choices: when the assistant finishes a turn
// by offering next steps, they come up as a bottom sheet, so picking one is a
// thumb-reachable tap instead of a hunt back up the transcript. The inline
// ChoiceButtons row (message-row.tsx) stays as the record of what was
// offered — dismissing the sheet (to type something else instead) leaves the
// same options sitting in the thread, still clickable.
function ChoiceSheet({
	choice,
	onSelect,
	onDismiss,
}: {
	choice: Choice;
	onSelect: (option: string) => void;
	onDismiss: () => void;
}) {
	return (
		<Sheet
			open
			onOpenChange={(open) => {
				if (!open) onDismiss();
			}}
		>
			<SheetContent side="bottom" className="mx-auto container-standard gap-0 pb-2">
				<SheetHeader>
					<SheetTitle>Where do you want to go next?</SheetTitle>
					<SheetDescription>Pick one, or close this and write your own reply.</SheetDescription>
				</SheetHeader>
				<SheetFooter>
					{choice.options.map((option) => (
						<Button
							key={option}
							type="button"
							variant="outline"
							className="w-full justify-start"
							onClick={() => onSelect(option)}
						>
							{option}
						</Button>
					))}
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}

/** One toast id for the whole end-session flow (apps/web/CLAUDE.md save-state
 * rule 3) — tapping End session twice replaces its own toast. */
const END_SESSION_TOAST = "end-session";

// A session lives in a fully distinct screen (#105): technique name, an
// in-progress indicator, and its own accent — a bottom ChoiceSheet reads as
// "pick one and keep talking here", but a session is its own place, hence the
// wide side sheet with a nested, independently-scoped ChatClient rather than
// folding its messages into the main thread's own transcript.
//
// Ending it (#117) has two triggers and one path: the model calling
// session_complete (which the nested ChatClient reports back via
// onSessionComplete) and this footer's End session control (the
// completeSession server action). Both flip the thread to completed; both end
// on the same wrap-up, then a hand-back to the main thread. The difference is
// only where the wrap-up is drawn: the model's own call already renders its
// card inline in the transcript, so re-drawing it in the footer would show
// the same text twice — a manual end has no such card, so the footer draws
// one.
function SessionSheet({ session, onDismiss }: { session: SessionStart; onDismiss: () => void }) {
	const [outcome, setOutcome] = useState<SessionOutcome | null>(null);
	const [drawWrapUp, setDrawWrapUp] = useState(false);
	const [ending, setEnding] = useState(false);

	async function endSession() {
		if (ending || outcome) return;
		setEnding(true);
		toast.loading("Ending session…", { id: END_SESSION_TOAST });
		try {
			const result = await completeSession(session.threadId);
			if (!result.ok) {
				toast.error("Couldn’t end this session", { id: END_SESSION_TOAST });
				return;
			}
			toast.success("Session ended", { id: END_SESSION_TOAST });
			setOutcome({
				toolCallId: `manual:${session.threadId}`,
				techniqueName: result.techniqueName ?? session.techniqueName,
				outcomeSummary: result.outcomeSummary,
			});
			setDrawWrapUp(true);
		} catch {
			toast.error("Couldn’t end this session", { id: END_SESSION_TOAST });
		} finally {
			setEnding(false);
		}
	}

	return (
		<Sheet
			open
			onOpenChange={(open) => {
				if (!open) onDismiss();
			}}
		>
			<SheetContent side="right" className="w-[90%] gap-0 sm:max-w-none">
				<SheetHeader className="border-b-2 border-accent">
					<SheetTitle>{session.techniqueName}</SheetTitle>
					<SheetDescription>{outcome ? "Completed" : "In progress"}</SheetDescription>
				</SheetHeader>
				<div className="flex flex-1 flex-col overflow-y-auto px-4">
					<ChatClient
						threadId={session.threadId}
						initialMessages={[]}
						// A resumed session (#101) opens on what the user already did
						// in it, loaded straight away — and with an empty composer,
						// since "I'd like to try…" is the wrong thing to say halfway
						// through something you started last week.
						initialInput={
							session.resumed ? undefined : `I'd like to try the ${session.techniqueName} technique.`
						}
						history={session.resumed ? { auto: true } : undefined}
						basePath="/sessions"
						onSessionComplete={(completed) => {
							setOutcome(completed);
							setDrawWrapUp(false);
						}}
					/>
				</div>
				<SheetFooter>
					{outcome ? (
						<>
							{drawWrapUp && (
								<SessionWrapUp
									techniqueName={outcome.techniqueName}
									outcomeSummary={outcome.outcomeSummary}
									backHref={null}
								/>
							)}
							<Button type="button" variant="outline" onClick={onDismiss}>
								Back to main thread
							</Button>
						</>
					) : (
						<Button type="button" variant="outline" disabled={ending} onClick={endSession}>
							{ending && <Loader2 className="animate-spin" />}
							End session
						</Button>
					)}
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}

const INPUT_PLACEHOLDERS = [
	"Check in on how you're feeling...",
	"Tell me what's on your mind...",
	"Describe what you're experiencing...",
	"What would help right now?",
	"Share your thoughts...",
];

function getRandomPlaceholder() {
	return INPUT_PLACEHOLDERS[Math.floor(Math.random() * INPUT_PLACEHOLDERS.length)];
}

// Deliberately not part of getRandomPlaceholder's own randomization: this is
// a SSR-ed client component, so a random pick made during the initial render
// would come out differently server-side vs. client-side and mismatch on
// hydration. The first paint always shows this fixed one — identical on both
// sides — and the effect below rerolls once the client has actually
// mounted, past hydration entirely.
const DEFAULT_PLACEHOLDER = INPUT_PLACEHOLDERS[0];

export function ChatClient({
	threadId,
	initialMessages,
	initialInput,
	basePath = "/sessions",
	skipUrlRewrite = false,
	history,
	onSessionComplete,
	autoSendPendingMessage = false,
	trackVisit = false,
}: {
	threadId?: string;
	initialMessages: UIMessage[];
	/** Prefills the composer (e.g. from a technique's "Start session" entry
	 * point) — editable, not auto-sent, so the user still chooses when and
	 * what to send first. */
	initialInput?: string;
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
	/** Fired once when the model closes this session with session_complete
	 * (#117), so the surface hosting the chat — today the session sheet —
	 * can switch to its completed state. Only meaningful for a session
	 * thread; the tool doesn't exist on a main thread. */
	onSessionComplete?: (outcome: SessionOutcome) => void;
	/** On mount, check `sessionStorage` for a message the landing page's
	 * composer stashed before this surface was reached (via sign-in, or a
	 * plain client navigation from `/`) — and, unlike `initialInput`, send it
	 * immediately rather than just prefilling the composer, since it's a
	 * message the user already committed to sending once. A no-op when
	 * nothing is stashed, which is the common case. */
	autoSendPendingMessage?: boolean;
	/** Keeps the visit's idle-timer cookie fresh on every sent message (see
	 * `@/lib/visit-session`) — `/you` passes this so `/`'s "is this an
	 * ongoing visit" redirect check stays accurate. A session thread (the
	 * session sheet) never passes this — it's always mid-thing, never a
	 * "visit" of its own. */
	trackVisit?: boolean;
}) {
	const [input, setInput] = useState(initialInput ?? "");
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

	// Stored scrollback, if this surface offers any (only the session sheet
	// does today — `/you` shows just the current visit, `/history` renders
	// its own read-only view).
	const {
		older,
		loading: loadingHistory,
		hasMore: hasMoreHistory,
		started: historyStarted,
		loadMore: loadHistory,
	} = useThreadHistory(threadId, history, transcriptRef, bottomRef);

	// Choice sets that must not open as a sheet: ones already answered or
	// dismissed here, plus everything that was on screen at mount. The sheet
	// is a reaction to a turn that just landed — a thread resumed at a
	// question shouldn't greet you with a modal on arrival. Both stay
	// available as the inline button row.
	const [handledChoiceIds, setHandledChoiceIds] = useState<string[]>(() =>
		choiceIdsIn(initialMessages)
	);

	// Same "not on arrival" rule as handledChoiceIds, plus manualSessionStart
	// for reopening an older sessions_start row explicitly (see
	// SessionStartRow) — that one's allowed to bypass the auto-open gating
	// entirely, since a deliberate click is never a surprise modal.
	const [handledSessionStartIds, setHandledSessionStartIds] = useState<string[]>(() =>
		sessionStartIdsIn(initialMessages)
	);
	const [manualSessionStart, setManualSessionStart] = useState<SessionStart | null>(null);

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

	const pathname = usePathname();

	// Out-of-credits hard stop (#106): a turn that 402s with `usage_limit`
	// never reaches the model — the composer is never disabled for it, so the
	// user can keep typing and sending. Each blocked send renders as a
	// `tool-upgrade_required` card, the same one the server persists (see
	// `/api/chat`) so a reload still ends on it.
	useEffect(() => {
		if (!error) return;
		const info = parseError(error);
		if (info.kind !== "usage_limit") return;
		const toolCallId = `synthetic-upgrade-required-${Date.now()}`;
		setMessages((current) => [
			...current,
			{
				id: toolCallId,
				role: "assistant",
				parts: [
					{
						type: "tool-upgrade_required",
						toolCallId,
						state: "output-available",
						input: {},
						output: { periodEnd: info.periodEnd, returnPath: pathname },
					},
				],
			} as UIMessage,
		]);
		// The synthetic card is now the record of this — clear the hook's own
		// error so the generic error banner below doesn't also render for the
		// same 402.
		clearError();
	}, [error, clearError, setMessages, pathname]);

	const isBusy = status === "submitted" || status === "streaming";
	// "submitted" covers the gap between sending and the first streamed
	// chunk arriving — there's no message content to render yet, so show a
	// dedicated thinking indicator instead of an empty stretch of silence.
	const isThinking = status === "submitted";

	// Once the server assigns a thread id (a brand-new chat's first
	// response), track it locally so the transport's `body()` sends it on
	// every later turn, and (unless `skipUrlRewrite`) move the URL to the
	// thread's permalink without a navigation/remount — a plain history
	// update is enough since the hook already holds all the state the
	// permalink page would load fresh.
	useEffect(() => {
		const last = messages.at(-1);
		const metadata = last?.metadata as { threadId?: string; slug?: string | null } | undefined;
		const metaThreadId = metadata?.threadId;
		if (metaThreadId && metaThreadId !== currentThreadId.current) {
			const wasNewChat = !currentThreadId.current;
			currentThreadId.current = metaThreadId;
			if (wasNewChat && !skipUrlRewrite) {
				window.history.replaceState(null, "", `${basePath}/${metadata?.slug ?? metaThreadId}`);
			}
		}
	}, [messages, basePath, skipUrlRewrite]);

	// Renews the visit's idle-timer cookie the moment a new message goes out
	// — called from submit() and selectOption(), i.e. every path that puts a
	// user message on the wire.
	function commitVisit() {
		if (trackVisit) touchVisit();
	}

	// Sends a message stashed by the landing page (`/`), if one is waiting.
	// `consumePendingMessage` clears the stash on the very first read, so
	// this is safe to run twice under StrictMode's dev double-invoke without
	// sending the message twice.
	useEffect(() => {
		if (!autoSendPendingMessage) return;
		const text = consumePendingMessage();
		if (text) {
			commitVisit();
			sendMessage({ text });
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [autoSendPendingMessage, sendMessage]);

	// Report a session the model just closed to whoever is hosting this chat
	// (the session sheet). Keyed on the tool call id so a re-render, or the
	// same completed call still sitting at the end of the transcript, only
	// ever reports once — and so a thread reopened after completion doesn't
	// re-announce an ending the user already saw.
	const reportedCompletionId = useRef<string | null>(null);
	useEffect(() => {
		if (!onSessionComplete) return;
		const completed = sessionCompleteFrom(messages.at(-1));
		if (!completed || reportedCompletionId.current === completed.toolCallId) return;
		reportedCompletionId.current = completed.toolCallId;
		onSessionComplete(completed);
	}, [messages, onSessionComplete]);

	function handlePromptSubmit(message: PromptInputMessage) {
		const text = message.text.trim();
		if (!text || isBusy) return;
		setInput("");
		commitVisit();
		sendMessage({ text });
	}

	// Sends a button's label (a present_choices option, or a mood rating from
	// the 1-10 scale) as if the user had typed it.
	function selectOption(option: string) {
		if (isBusy) return;
		if (activeChoice) markChoiceHandled(activeChoice.toolCallId);
		commitVisit();
		sendMessage({ text: option });
	}

	function markSessionStartHandled(toolCallId: string) {
		setHandledSessionStartIds((handled) =>
			handled.includes(toolCallId) ? handled : [...handled, toolCallId]
		);
	}

	function markChoiceHandled(toolCallId: string) {
		setHandledChoiceIds((handled) =>
			handled.includes(toolCallId) ? handled : [...handled, toolCallId]
		);
	}

	// usage_limit errors never reach here — the effect above intercepts them
	// (synthetic card + clearError) before this render settles, so only a
	// genuine mid-stream failure shows the generic retry banner.
	const errorInfo = error ? parseError(error) : null;
	const genericError = errorInfo?.kind === "generic" ? errorInfo : null;

	// Whether the newest assistant turn stopped for lack of output budget
	// rather than because it was finished (`/api/chat` flags it on the
	// message's metadata). Only ever true for a turn streamed in this
	// session: metadata isn't persisted, so a reload shows the partial reply
	// without the notice — fine, since the offer to continue is only useful
	// while the thread is still in front of you.
	const lastMessage = messages.at(-1);
	const lastWasTruncated =
		!isBusy &&
		lastMessage?.role === "assistant" &&
		(lastMessage.metadata as { truncated?: boolean } | undefined)?.truncated === true;

	// The offer to raise as a sheet: the newest turn's choices, once that turn
	// has finished streaming (mid-stream the model may still be writing, and a
	// sheet sliding up over a half-written reply reads as an interruption).
	const newestChoice = choiceFrom(lastMessage);
	const activeChoice =
		!isBusy && newestChoice && !handledChoiceIds.includes(newestChoice.toolCallId)
			? newestChoice
			: null;

	// Same pattern as activeChoice, for a session the model just started —
	// plus manualSessionStart, set when the user taps "Open session" on an
	// older SessionStartRow (that always wins, regardless of isBusy/handled).
	const newestSessionStart = sessionStartFrom(lastMessage);
	const activeSessionStart =
		!isBusy && newestSessionStart && !handledSessionStartIds.includes(newestSessionStart.toolCallId)
			? newestSessionStart
			: null;
	const sessionStartToShow = manualSessionStart ?? activeSessionStart;

	function dismissSessionSheet() {
		if (manualSessionStart) {
			setManualSessionStart(null);
		} else if (activeSessionStart) {
			markSessionStartHandled(activeSessionStart.toolCallId);
		}
	}

	return (
		<div className="flex min-h-[70vh] flex-1 flex-col">
			<Conversation instance={stickToBottom} className="flex-1">
				<ConversationContent className="gap-4 py-8">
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
						<ChatMessageRow
							key={message.id}
							message={message}
							interactive={false}
							onSelectOption={selectOption}
							onOpenSession={setManualSessionStart}
						/>
					))}

					{messages.map((message) => (
						<ChatMessageRow
							key={message.id}
							message={message}
							interactive={!isBusy && message.id === messages.at(-1)?.id}
							onSelectOption={selectOption}
							onOpenSession={setManualSessionStart}
						/>
					))}
					{lastWasTruncated && (
						<TruncatedNotice onContinue={() => selectOption("Continue.")} disabled={isBusy} />
					)}
					{isThinking && <ThinkingIndicator />}
					<div ref={bottomRef} />
				</ConversationContent>
				<ConversationScrollButton />
			</Conversation>

			{genericError && (
				<div className="mb-4 flex animate-in fade-in-0 slide-in-from-top-1 items-center justify-between gap-4 bg-destructive/5 px-4 py-3 text-sm duration-300">
					<p className="text-balance">{genericError.message}</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							clearError();
							regenerate();
						}}
					>
						Try again
					</Button>
				</div>
			)}

			{activeChoice && (
				<ChoiceSheet
					choice={activeChoice}
					onSelect={selectOption}
					onDismiss={() => markChoiceHandled(activeChoice.toolCallId)}
				/>
			)}

			{sessionStartToShow && (
				<SessionSheet session={sessionStartToShow} onDismiss={dismissSessionSheet} />
			)}

			<PromptInput onSubmit={handlePromptSubmit}>
				<PromptInputBody>
					<PromptInputTextarea
						value={input}
						onChange={(e) => setInput(e.target.value)}
						placeholder={placeholder}
						disabled={isBusy}
					/>
				</PromptInputBody>
				<PromptInputFooter>
					<PromptInputTools>
						{/* The quick-start row's actions, always reachable here (#118)
						    — so switching a technique or logging a check-in mid-
						    conversation is one tap, not a retyped message. */}
						{QUICK_ACTIONS.map(({ label, description, message, icon: Icon }) => (
							<PromptInputButton
								key={label}
								disabled={isBusy}
								onClick={() => selectOption(message)}
								aria-label={label}
								tooltip={{ content: `${label} — ${description}` }}
							>
								<Icon className="size-4" />
							</PromptInputButton>
						))}
					</PromptInputTools>
					<PromptInputSubmit
						status={status}
						disabled={isBusy || input.trim().length === 0}
						aria-label="Send message"
					/>
				</PromptInputFooter>
			</PromptInput>
			<p className="pt-2 pb-6 text-center text-xs text-muted-foreground">
				{APP_NAME} is AI and can make mistakes. It isn&rsquo;t a substitute for care from a
				qualified professional.
			</p>
		</div>
	);
}
