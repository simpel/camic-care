"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import { useStickToBottom } from "use-stick-to-bottom";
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
import { Bug, Check, Sparkles } from "lucide-react";
import type { SessionTechniqueSummary } from "@repo/db/queries";
import { toast } from "sonner";
import { consumePendingMessage } from "@/lib/pending-message";
import { consumePendingDirectAction, MAIN_NAV_ACTION_EVENT } from "@/lib/pending-direct-action";
import { stashPendingRetry, consumePendingRetry } from "@/lib/pending-retry";
import { touchVisit } from "@/lib/visit-session";
import { isProduction } from "@/lib/is-production";
import { Suggestions, Suggestion } from "@repo/ui/components/ai-elements/suggestion";
import { SlashCommandMenu } from "./slash-command-menu";
import { ActiveSkillBanner } from "./active-skill-banner";
import { findSkill } from "./skills-registry";
import { copySessionDebugToClipboard } from "./session-debug";
import { NewTopicPrompt } from "./new-topic-prompt";
import { QUICK_ACTIONS, type DirectQuickAction } from "./quick-action-cards";
import { SESSION_KICKOFF_MESSAGE } from "./session-kickoff";
import {
	ChatHistory,
	HistoryTop,
	TopicShiftDivider,
	useThreadHistory,
	topicShiftIdsIn,
} from "./thread-history";
import {
	ChatMessageRow,
	blockingChoiceIn,
	pickedChoicesIn,
	sessionCompleteFrom,
	upgradeRequiredFrom,
	ThinkingIndicator,
	TruncatedNotice,
	type DistressSubmission,
	type SessionOutcome,
} from "./message-row";
import type { SessionStartRequest } from "@repo/ui/chat-cards";
import { AppName } from "@/src/components/app-name";
import { chatError, parseChatErrorBody } from "./chat-errors";

type ChatErrorInfo =
	| { kind: "usage_limit"; periodEnd: string | null; currentPlanCredits: number | null }
	| { kind: "duplicate" }
	| { kind: "generic"; message: string; retryable: boolean };

/**
 * Turn whatever `useChat` failed with into something worth reading.
 *
 * `error.message` is never it: for any non-OK response the AI SDK puts the
 * raw response body in there, and for a broken stream it puts the server's
 * `errorText`. Rendering that echoed `/api/chat`'s JSON at users
 * (`{"error":"unauthorized"}`), and for a stream failure it printed the SDK's
 * default `"An error occurred."` — no sentence, no next step, and one
 * misconfigured `onError` away from leaking a provider error. So the message
 * is only ever read for a code, and the copy always comes from
 * `chat-errors.ts`.
 */
function parseError(error: Error): ChatErrorInfo {
	const { code, body } = parseChatErrorBody(error.message);
	if (code === "usage_limit") {
		const periodEnd = body?.periodEnd;
		const currentPlanCredits = body?.currentPlanCredits;
		return {
			kind: "usage_limit",
			periodEnd: typeof periodEnd === "string" ? periodEnd : null,
			currentPlanCredits: typeof currentPlanCredits === "number" ? currentPlanCredits : null,
		};
	}
	// `/api/chat` 409s when the message id this send carries is already on the
	// thread — a double-tap, a second tab, or (the common case) "Try again"
	// resending a turn whose user half was durably persisted before its reply
	// failed to start. Its own kind rather than `generic`, even though
	// `chat-errors.ts` does carry copy for a `duplicate` banner: there is
	// nothing to retry (`regenerate()` would resend the same id and hit this
	// same response forever), and the effect below recovers by reloading to
	// show the turn that did land — strictly better than any sentence.
	if (code === "duplicate") return { kind: "duplicate" };
	return { kind: "generic", ...chatError(code) };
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

/** Its counterpart at the other end: one id for the start flow, so tapping
 * two start buttons in a row replaces the toast instead of stacking two. */
const SESSION_START_TOAST = "session-start";

/** Fired when a send turns out to be a duplicate of an already-persisted
 * turn (see `parseError`'s `"duplicate"` case) — stable so a second 409 in
 * a row (e.g. a stuck "Try again") replaces the toast rather than stacking. */
const DUPLICATE_TURN_TOAST = "duplicate-turn";

/**
 * How many further user messages have to go by before a *declined* new-topic
 * proposal can be raised again.
 *
 * The classifier runs on every turn and only sees the last few messages
 * (TOPIC_SHIFT_CONTEXT_MESSAGES, topic-shift.ts), so a subject it has already
 * been told isn't a new topic will keep looking like one on the next turn,
 * and the next. Without this, saying no once would just mean being asked
 * again immediately — a prompt that can't take no for an answer. Counted in
 * turns rather than elapsed time on purpose: nothing about topics keys off
 * the clock any more.
 */
const TOPIC_PROPOSAL_COOLDOWN_TURNS = 3;

export function ChatClient({
	threadId,
	initialMessages,
	initialInput,
	autoSendInitialInput = false,
	basePath = "/sessions",
	skipUrlRewrite = false,
	history,
	onSessionComplete,
	autoSendPendingMessage = false,
	trackVisit = false,
	isSession = false,
	autoKickoff = false,
	transcriptLead,
	technique,
}: {
	threadId?: string;
	initialMessages: UIMessage[];
	/** Prefills the composer (e.g. from a technique's "Start session" entry
	 * point) — editable, not auto-sent, so the user still chooses when and
	 * what to send first (unless \`autoSendInitialInput\` is true). */
	initialInput?: string;
	/** If true, the \`initialInput\` is sent automatically on mount instead of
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
	/** Whether `threadId` is a technique/practice session rather than the
	 * main thread — swaps the composer's quick-action row (goals, insights,
	 * ...) for the single End session action, since none of those tools exist
	 * in a session thread. Can't be inferred from `onSessionComplete` alone:
	 * `/sessions/{slug}`'s permalink view for an in-progress session renders
	 * this same component with no completion callback to hand it, since
	 * nothing there needs telling. Defaults to false (the main-thread row). */
	isSession?: boolean;
	/** Whether this surface should start the conversation itself when the
	 * thread is still nothing but its opener — see `SESSION_KICKOFF_MESSAGE`
	 * and the effect below. Only the session hosts pass it; the main thread
	 * opens on a greeting that is genuinely waiting for the user. */
	autoKickoff?: boolean;
	/** Rendered at the very top of the transcript, above any scrollback — the
	 * session sheet's technique strip (`session-technique.tsx`). Part of the
	 * scrolling column on purpose: it's orientation for the first moments of a
	 * session and should scroll away once the exercise is under way, unlike
	 * the header's chips, which don't. */
	transcriptLead?: ReactNode;
	/** The session technique summary, passed by session surfaces for rich
	 * technique orientation and debug export. */
	technique?: SessionTechniqueSummary | null;
}) {
	const [input, setInput] = useState(autoSendInitialInput ? "" : (initialInput ?? ""));
	const [placeholder, setPlaceholder] = useState(DEFAULT_PLACEHOLDER);
	const [hasCopiedDebug, setHasCopiedDebug] = useState(false);
	const copiedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		return () => {
			if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
		};
	}, []);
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

	// The session sheet only ever opens from something the user just did: the
	// technique card's own start button (`startSession` below), or "Open
	// session" on a past start row (`SessionStartRow`). Both land here.
	//
	// There used to be a third way in, and it was the problem: a
	// `sessions_start` tool call in the newest assistant turn opened this
	// sheet by itself once the stream finished. Since the model made that call
	// on its own, the first a user knew of a session could be the modal for
	// one — so the auto-open is gone along with the tool. Opening is a
	// consequence of tapping now, never of a turn landing.
	const sessionStartPending = false;

	const [topicProposed, setTopicProposed] = useState(false);
	// The last assistant message id whose topic metadata has been applied, so
	// the effects below act once per turn rather than on every render that
	// touches `messages`.
	const appliedTopicMetaRef = useRef<string | null>(null);
	// The user-turn count at which a proposal was last declined, so the next
	// few turns don't re-ask (see TOPIC_PROPOSAL_COOLDOWN_TURNS). A ref, and
	// so per-mount: the proposal it suppresses is itself ephemeral, and a
	// reload is a fair moment to let the question be asked once more.
	const declinedAtUserTurnRef = useRef<number | null>(null);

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

	// Both topic signals arrive on the finished assistant message's metadata,
	// set by `/api/chat`'s `messageMetadata` at the stream's finish part. They
	// used to come back as response headers intercepted in a `fetch` override,
	// which forced the server to decide the classified half before the body
	// could start streaming — a whole model round-trip in front of the first
	// token, for a card that can't be shown until streaming ends anyway.
	//
	// Keyed on the assistant message's id so this applies once per turn rather
	// than on every render that touches `messages`.
	useEffect(() => {
		const last = messages.at(-1);
		if (!last || last.role !== "assistant") return;
		const meta = last.metadata as
			| { topicShift?: boolean; topicShiftProposed?: boolean }
			| undefined;
		// No topic keys means the finish part hasn't landed yet — mid-stream
		// metadata carries only the thread id.
		if (meta?.topicShift === undefined && meta?.topicShiftProposed === undefined) return;
		if (appliedTopicMetaRef.current === last.id) return;
		appliedTopicMetaRef.current = last.id;

		// The confirmed half patches the *user* message this turn sent, not the
		// assistant reply: that's the row persisted server-side
		// (ChatMessage.topicShift) and what topicShiftIdsIn checks. The hard
		// (client-known) signal doesn't need this — it sets `isNewTopicEntry`
		// on the message directly at send time.
		if (meta.topicShift !== undefined) {
			const topicShift = meta.topicShift;
			setMessages((current) => {
				const lastUserIndex = current.map((m) => m.role).lastIndexOf("user");
				if (lastUserIndex === -1) return current;
				const target = current[lastUserIndex]!;
				if ((target.metadata as { topicShift?: boolean } | undefined)?.topicShift === topicShift) {
					return current;
				}
				return current.map((m, i) =>
					i === lastUserIndex
						? ({ ...m, metadata: { ...(m.metadata ?? {}), topicShift } } as UIMessage)
						: m
				);
			});
		}

		// The proposal half raises the card. Any *new* turn clears it first
		// (see the send helpers), so the card on screen always belongs to the
		// newest user message — the row `markTopicBoundary` marks if confirmed.
		if (meta.topicShiftProposed !== undefined) {
			const declinedAt = declinedAtUserTurnRef.current;
			const withinCooldown =
				declinedAt !== null && userTurnCount - declinedAt < TOPIC_PROPOSAL_COOLDOWN_TURNS;
			setTopicProposed(meta.topicShiftProposed && !withinCooldown);
		}
	}, [messages, setMessages, userTurnCount]);

	// Retract the card the moment anything new goes out, whichever path sent
	// it (composer, a choice button, a quick action, a direct action). Keying
	// on `status` rather than patching every send helper is what makes that
	// exhaustive — and it's what keeps "the newest user message" a safe target
	// for markTopicBoundary.
	useEffect(() => {
		if (status === "submitted") setTopicProposed(false);
	}, [status]);

	// Commits the boundary the card is offering, then patches the same message
	// metadata the soft-signal effect above would have set, so the divider
	// appears immediately instead of waiting for a reload.
	async function confirmNewTopic(): Promise<boolean> {
		const activeThreadId = currentThreadId.current;
		if (!activeThreadId) return false;
		// The card belongs to the newest user message, and that message's id is
		// now also its persisted row's id (`appendUserTurn`) — so name it
		// rather than leaving the server to re-derive "newest", which another
		// in-flight turn could have moved on by the time this lands.
		const targetMessageId = messages.filter((m) => m.role === "user").at(-1)?.id;
		try {
			const res = await fetch("/api/chat/topic-shift", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ threadId: activeThreadId, messageId: targetMessageId }),
			});
			if (!res.ok) return false;
		} catch {
			return false;
		}
		setMessages((current) => {
			const lastUserIndex = current.map((m) => m.role).lastIndexOf("user");
			if (lastUserIndex === -1) return current;
			return current.map((m, i) =>
				i === lastUserIndex
					? ({ ...m, metadata: { ...(m.metadata ?? {}), topicShift: true } } as UIMessage)
					: m
			);
		});
		// A boundary now exists, so the window the classifier compares against
		// restarts here — an earlier "no" says nothing about the next topic.
		declinedAtUserTurnRef.current = null;
		setTopicProposed(false);
		return true;
	}

	/** "No, keep going" — writes nothing, and holds the question back for the
	 * next few turns so declining once actually sticks. */
	function declineNewTopic() {
		declinedAtUserTurnRef.current = userTurnCount;
		setTopicProposed(false);
	}

	// Only messages carrying a `createdAt` in metadata (loaded scrollback, or
	// `/you`'s current-visit initial messages) can open a divider — a message
	// still being typed/streamed never does, so recomputing this on every
	// streaming render is harmless: nothing about the live tail changes it.
	// A persisted (or, for the hard signal, client-known) fact — and always
	// one the user created deliberately. Nothing is derived from elapsed time.
	const topicShiftIds = topicShiftIdsIn([...older, ...messages]);

	const pathname = usePathname();
	const searchParams = useSearchParams();

	// Out-of-credits hard stop (#106): a turn that 402s with `usage_limit`
	// never reaches the model — the composer is never disabled for it, so the
	// user can keep typing and sending. Each blocked send renders as a
	// `tool-upgrade_required` card, the same one the server persists (see
	// `/api/chat`) so a reload still ends on it.
	useEffect(() => {
		if (!error) return;
		const info = parseError(error);
		if (info.kind !== "usage_limit") return;
		// The message that triggered this 402 is never persisted server-side
		// (see `/api/chat`'s comment) — `useChat` has already appended it
		// locally though (the assistant reply never arrived), so it's still
		// the last item here. Stash its text so the thread can auto-resend it
		// once the user upgrades and comes back from Stripe Checkout.
		const triggeringMessage = messages.at(-1);
		if (triggeringMessage?.role === "user") {
			const text = triggeringMessage.parts
				.filter((part): part is { type: "text"; text: string } => part.type === "text")
				.map((part) => part.text)
				.join("");
			if (text) stashPendingRetry(pathname, text);
		}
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
						output: {
							periodEnd: info.periodEnd,
							returnPath: pathname,
							currentPlanCredits: info.currentPlanCredits,
						},
					},
				],
			} as UIMessage,
		]);
		// The synthetic card is now the record of this — clear the hook's own
		// error so the generic error banner below doesn't also render for the
		// same 402.
		clearError();
	}, [error, clearError, setMessages, pathname, messages]);

	// The 409 duplicate case (see `parseError`): the turn this send collided
	// with is already durable, so there's nothing local state can patch its
	// way to — a stale `messages` array is the actual problem. A full reload
	// re-fetches the thread's true state (a reply that did land, or an
	// orphaned user turn with none, if that's genuinely what happened) rather
	// than leaving the "Try again" banner up to loop the same 409 forever.
	useEffect(() => {
		if (!error) return;
		if (parseError(error).kind !== "duplicate") return;
		toast.error("That message already went through — refreshing to show it.", {
			id: DUPLICATE_TURN_TOAST,
		});
		window.location.reload();
	}, [error]);

	// Auto-resume after a successful upgrade (#106 follow-up): `/checkout/return`
	// sends the browser back here with `?upgraded=1` once the subscription is
	// synced. If the thread was blocked on a `tool-upgrade_required` card,
	// flip it to the resolved/success state and resend whatever message got
	// blocked — the user never has to notice the thread stalled at all.
	useEffect(() => {
		if (searchParams.get("upgraded") !== "1") return;
		const blocked = upgradeRequiredFrom(messages.at(-1));
		if (!blocked || blocked.resolved) return;
		setMessages((current) =>
			current.map((message, index) => {
				if (index !== current.length - 1) return message;
				return {
					...message,
					parts: message.parts.map((part) =>
						part.type === "tool-upgrade_required"
							? { ...part, output: { ...(part as { output?: object }).output, resolved: true } }
							: part
					),
				} as UIMessage;
			})
		);
		const pendingText = consumePendingRetry(pathname);
		if (pendingText && !isBusy) {
			commitVisit();
			sendMessage({ text: pendingText });
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchParams, messages, pathname, setMessages, sendMessage]);

	// When arriving with ?skill=slug (e.g. from an article CTA, library guide, or invite),
	// automatically kick off the inline skill in this thread.
	useEffect(() => {
		const skillParam = searchParams.get("skill");
		if (!skillParam || isBusy) return;
		const skill = findSkill(skillParam);
		const cmd = skill ? `/${skill.command}` : `/${skillParam}`;
		window.history.replaceState({}, "", pathname);
		commitVisit();
		sendMessage({ text: cmd });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [searchParams, isBusy, pathname, sendMessage]);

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
	// sending the message twice. Arriving here via this stash is always a
	// fresh topic (topic-shift detection, execute.ts) — the `/` landing
	// composer is purely "start a new visit" (see app/page.tsx's own doc
	// comment), never a continuation of whatever the main thread was already
	// talking about — so this is the hard, no-LLM signal case, known
	// client-side at send time rather than waiting on the model to notice.
	useEffect(() => {
		if (!autoSendPendingMessage) return;
		const pending = consumePendingMessage();
		if (pending && !isBusy) {
			commitVisit();
			sendMessage({
				text: pending.text,
				metadata: { isNewTopicEntry: true, ...(pending.hidden ? { hidden: true } : {}) },
			});
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [autoSendPendingMessage, sendMessage]);

	// Same handoff as above, for a quick-action card's `direct` action tapped
	// on the `/` landing composer (pending-direct-action.ts) — that surface
	// has no live thread yet, so it stashes and navigates here instead of
	// rendering the tool card itself. `consumePendingDirectAction` clears the
	// stash on first read, same StrictMode-safety as consumePendingMessage.
	useEffect(() => {
		if (!autoSendPendingMessage) return;
		const pending = consumePendingDirectAction();
		if (pending && !isBusy) runDirectAction(pending.action, pending.newTopic);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [autoSendPendingMessage]);

	// The live counterpart to the stash above (pending-direct-action.ts's
	// doc comment): the header nav's Sessions/Insights links dispatch this
	// event whenever the visitor might already be sitting on `/you` — the
	// stash alone only fires on mount, which a same-URL `router.push` never
	// triggers. The listener itself is registered once, so it goes through a
	// ref (kept current every render) rather than closing over `runDirectAction`
	// directly — otherwise it'd keep calling the mount-time closure forever,
	// checking `isBusy`/`directActionPending` against whatever they were on
	// first render instead of the current turn.
	const runDirectActionRef = useRef(runDirectAction);
	runDirectActionRef.current = runDirectAction;
	useEffect(() => {
		if (!autoSendPendingMessage) return;
		function onMainNavAction(event: Event) {
			runDirectActionRef.current((event as CustomEvent<Parameters<typeof runDirectAction>[0]>).detail);
		}
		window.addEventListener(MAIN_NAV_ACTION_EVENT, onMainNavAction);
		return () => window.removeEventListener(MAIN_NAV_ACTION_EVENT, onMainNavAction);
	}, [autoSendPendingMessage]);

	// Sends the initialInput automatically on mount if requested. Uses a ref
	// to ensure it strictly fires once, even under StrictMode double-invoke.
	const initialInputSent = useRef(false);
	useEffect(() => {
		if (!autoSendInitialInput || !initialInput || initialInputSent.current || isBusy) return;
		initialInputSent.current = true;
		commitVisit();
		sendMessage({ text: initialInput });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [autoSendInitialInput, initialInput, sendMessage]);

	// Kicks the session off (#session-start UX): a fresh session's transcript
	// is one persisted assistant message and nothing else, and the next move
	// belonged to a user who had just tapped a button — so the app takes the
	// first turn on their behalf and the model answers with the session's real
	// opening, streamed under a thinking indicator like any other reply.
	//
	// Conditioned on the *whole* transcript (`older` too, which is where a
	// resumed session's scrollback lands) having no user message: an opened-
	// but-never-answered session reopened a week later still deserves its
	// kickoff, and one with a single reply in it must never get a second.
	// Gated on history having settled for the same reason — mid-load, `older`
	// is empty and every resumed session looks untouched.
	const kickedOff = useRef(false);
	useEffect(() => {
		if (!autoKickoff || kickedOff.current || isBusy || loadingHistory) return;
		if (messages.length === 0) return;
		if ([...older, ...messages].some((message) => message.role === "user")) return;
		kickedOff.current = true;
		sendMessage({ text: SESSION_KICKOFF_MESSAGE, metadata: { hidden: true } });
	}, [autoKickoff, older, messages, isBusy, loadingHistory, sendMessage]);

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
		commitVisit();
		sendMessage({ text: option });
	}

	// Sends a real model turn without rendering a user bubble for it — for a
	// quick action whose message is a canned prompt (e.g. "Suggest a
	// technique") rather than something the user actually typed. Unlike
	// selectOption, this must not read as a fake user turn (see
	// message-row.tsx's `hidden` metadata check).
	function sendHiddenMessage(text: string) {
		if (isBusy) return;
		commitVisit();
		sendMessage({ text, metadata: { hidden: true } });
	}

	// Drops an assistant message straight into the thread — for a card action
	// that needs to prompt the user for more input (GoalsCard's "Add goal")
	// rather than resolve against a canned phrase. Appended locally only,
	// same as `dismissSessionSheet`'s session-reference card below: there's
	// nothing for the model to respond to yet, so this isn't a model turn,
	// just a chat-shaped prompt.
	function sendDirectMessage(text: string) {
		setMessages((current) => [
			...current,
			{
				id: `direct-message-${Date.now()}`,
				role: "assistant",
				parts: [{ type: "text", text }],
			} as UIMessage,
		]);
	}

	// Whether a direct quick action's fetch is in flight — separate from
	// `isBusy` (that one guards the model stream) so the composer row stays
	// disabled for the beat between tapping "Goals"/"Gain insights" and the
	// synthetic card landing, without touching useChat's own status.
	const [directActionPending, setDirectActionPending] = useState(false);

	// Appends (or, once the fetch resolves, patches) an assistant message
	// carrying one tool part — same shape a real model-driven tool call would
	// leave in `messages`, so the existing CHAT_CARDS renderer
	// (message-row.tsx) draws it identically either way.
	//
	// No longer only local: `/api/chat/actions` persists the same row under
	// this same id, so what's on screen now and what a reload loads are one
	// message. `newTopic` rides along as `isNewTopicEntry` metadata purely so
	// the "New topic" divider appears on this render — the persisted row
	// carries the boundary itself (`ChatMessage.topicShift`), which is what
	// survives.
	function upsertDirectToolMessage(
		id: string,
		type: DirectQuickAction["toolType"],
		state: "input-streaming" | "output-available" | "output-error",
		output?: unknown,
		newTopic = false
	) {
		setMessages((current) => {
			const existing = current.find((message) => message.id === id);
			const part = { type, toolCallId: id, state, input: {}, output };
			const metadata = newTopic ? ({ isNewTopicEntry: true } as UIMessage["metadata"]) : undefined;
			if (existing) {
				return current.map((message) =>
					message.id === id ? ({ ...message, parts: [part] } as UIMessage) : message
				);
			}
			return [...current, { id, role: "assistant", parts: [part], metadata } as UIMessage];
		});
	}

	/**
	 * Runs a `direct` quick action: `POST /api/chat/actions` answers it from
	 * the database and records it in the main thread, and its own card renders
	 * the result — no model turn (see quick-action-cards.tsx's
	 * DirectQuickAction doc comment). Shared by the composer's quick-action
	 * row, the header nav, and the mount effect that picks up an action
	 * stashed by the `/` landing composer's cards.
	 *
	 * Every action goes through the route, including the mood scale, which
	 * fetches nothing. It used to short-circuit here for exactly that reason,
	 * and the cost was that being asked for a rating left no trace: the row
	 * the route writes is the trace, and "how did I end up rating my mood" is
	 * as much a part of the transcript as the rating itself.
	 *
	 * `newTopic` is true only for an action stashed by `/` — a deliberate
	 * fresh start, unlike the same card tapped mid-conversation
	 * (pending-direct-action.ts).
	 */
	async function runDirectAction(direct: DirectQuickAction, newTopic = false) {
		if (isBusy || directActionPending) return;
		commitVisit();
		const id = `direct-${direct.toolType}-${Date.now()}`;
		setDirectActionPending(true);
		upsertDirectToolMessage(id, direct.toolType, "input-streaming", undefined, newTopic);
		try {
			const res = await fetch("/api/chat/actions", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ id, toolType: direct.toolType, newTopic }),
			});
			if (!res.ok) throw new Error(`/api/chat/actions responded ${res.status}`);
			const { output } = (await res.json()) as { output: unknown };
			upsertDirectToolMessage(id, direct.toolType, "output-available", output, newTopic);
		} catch (err) {
			console.error("[chat] quick action failed", err);
			upsertDirectToolMessage(id, direct.toolType, "output-error", undefined, newTopic);
		} finally {
			setDirectActionPending(false);
		}
	}

	// The composer's quick-action row (below): anything without `direct`
	// (Suggest a technique — genuinely needs the model's judgment) sends its
	// canned message to the model directly, without a fake user bubble.
	function runQuickAction(action: (typeof QUICK_ACTIONS)[number]) {
		if (!action.direct) {
			sendHiddenMessage(action.message);
			return;
		}
		runDirectAction(action.direct);
	}

	// The composer's End session button — routes into the conversation so the
	// model still gets to ask its closing question (system-prompt.ts's "How
	// this session ends") before calling session_complete, rather than
	// closing client-side.
	function requestEndSession() {
		if (!isSession) return;
		selectOption("I'd like to end this session now.");
	}

	async function handleCopyDebugData() {
		const outcome = sessionCompleteFrom(messages.at(-1)) ?? sessionCompleteFrom(older.at(-1));
		const success = await copySessionDebugToClipboard({
			threadId: currentThreadId.current,
			status,
			isBusy,
			awaitingChoice,
			pickedChoices,
			error: genericError?.message ?? error?.message ?? null,
			outcome,
			technique,
			messages: [...older, ...messages],
			url: typeof window !== "undefined" ? window.location.href : undefined,
			timestamp: new Date().toISOString(),
			userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
		});
		if (success) {
			setHasCopiedDebug(true);
			if (copiedTimeoutRef.current) clearTimeout(copiedTimeoutRef.current);
			copiedTimeoutRef.current = setTimeout(() => setHasCopiedDebug(false), 2000);
		}
	}

	/**
	 * Opens a practice session, from a technique card's "Start session" or its
	 * general-session option. The one path in the chat UI that creates one:
	 * `POST /api/chat/sessions` does the write (and records it in the main
	 * thread), and only then does the sheet open.
	 *
	 * Deliberately not a message sent back through the model, which is what
	 * the card's button used to do ("Let's practice X") — a tap that has to be
	 * interpreted can produce a different tool call, a follow-up question, or
	 * nothing, and the user has no way to tell which. The response's
	 * `toolCallId` matches the row the route persisted, so the part appended
	 * here is the same message a reload loads rather than a second copy of it.
	 */
	/**
	 * Runs a technique skill inline in the main conversation (#254-#259 inline skills protocol).
	 *
	 * Directly triggers the technique skill's slash command or guided practice prompt
	 * in the unified thread, rendering progress and tools inline.
	 */
	function startSession(request: SessionStartRequest) {
		if (sessionStartPending || isBusy || !request.techniqueSlug) return;
		if (request.offerId) {
			dismissOffer(request.offerId);
		}
		commitVisit();
		const skill = findSkill(request.techniqueSlug);
		const cmd = skill ? `/${skill.command}` : `/${request.techniqueSlug}`;
		sendMessage({ text: cmd });
		toast.success(`Starting ${skill?.name ?? "exercise"}`, { id: SESSION_START_TOAST });
	}

	/**
	 * Resolves a technique offer as `dismissed` — the card's "Not for me" tap.
	 * Deliberately not wired through the save-state toast/pending pattern the
	 * rest of this file follows: the card already gives its own instant,
	 * optimistic reaction (`TechniqueCard`'s local `dismissed` state), and
	 * `resolveTechniqueOffer` behind this route swallows its own failures —
	 * there is no error worth surfacing for a write nobody is waiting on.
	 */
	function dismissOffer(offerId: string) {
		fetch("/api/chat/offers/dismiss", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ offerId }),
		}).catch((err) => {
			console.error("[chat] failed to dismiss technique offer", err);
		});
	}

	/**
	 * Records a tap on a session's distress scale, and then says it out loud.
	 *
	 * Two effects from one tap, on purpose. The POST is the record: these
	 * readings are subtracted from each other to produce the only measure the
	 * product has of whether a technique helped, so it must not depend on the
	 * model choosing to save anything — which is how `request_mood_rating`
	 * works and is fine for a check-in, where the number *is* the message.
	 * Sending it into the conversation is the reply: the model should be able
	 * to react to "8" the way a person would, rather than the reading vanishing
	 * into a table.
	 *
	 * Awaiting the write before speaking, unlike `dismissOffer`'s
	 * fire-and-forget: the turn that follows can close the session, and a
	 * `post` reading still in flight when `session_complete` lands would race
	 * its own summary. It's one indexed upsert, and the send is already
	 * gated on the composer.
	 */
	const distressSubmittingRef = useRef(false);
	async function submitDistress({ threadId, phase, distress }: DistressSubmission) {
		if (distressSubmittingRef.current) return;
		distressSubmittingRef.current = true;
		try {
			const res = await fetch("/api/practice-ratings", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					threadId,
					phase,
					distress,
					skipped: distress === null,
				}),
			});
			if (!res.ok) throw new Error(`practice rating rejected: ${res.status}`);
		} catch (err) {
			// Logged, never surfaced. The person answered a question; telling
			// them the answer failed to file gives them nothing to do about it,
			// and the conversation should carry on either way. A missing reading
			// is already first-class downstream — the reward records it as
			// unmeasured rather than as no change.
			console.error("[chat] failed to record practice rating", err);
		} finally {
			distressSubmittingRef.current = false;
		}
		selectOption(distress === null ? "I'd rather not put a number on it." : String(distress));
	}

	// usage_limit and duplicate errors never reach here — the two effects
	// above intercept them (synthetic card + clearError; toast + reload)
	// before this render settles, so only a genuine mid-stream failure shows
	// the generic retry banner.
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

	// Which present_choices sets have already been answered (message-row.tsx
	// draws those as a picked state rather than a live offer). Computed over
	// the whole visible transcript, scrollback included, so the pair is never
	// split across the two lists rendered below.
	const pickedChoices = pickedChoicesIn([...older, ...messages]);

	// A live question holds the conversation until it's answered: the composer
	// and the quick actions are disabled, so the only way on is one of the
	// card's own options. That's never a dead end — every real question draws
	// CHOICE_OPT_OUT_LABEL as its last row, which releases the lock and tells
	// the model to keep talking rather than press for an answer.
	const blockingChoice = blockingChoiceIn(messages);
	const awaitingChoice = blockingChoice !== null && !isBusy;

	// Active skill detected from the latest assistant message, unless wrapped up with skill_complete
	const activeSkillSlug = (() => {
		for (let i = messages.length - 1; i >= 0; i--) {
			const m = messages[i];
			if (m && m.role === "assistant") {
				const isCompleted = m.parts.some(
					(p) => p.type === "tool-skill_complete" || p.type === "tool-session_complete"
				);
				if (isCompleted) return null;
				const metaTech = (m.metadata as { techniqueSlug?: string } | undefined)?.techniqueSlug;
				if (metaTech) return metaTech;
				for (const p of m.parts) {
					if (p && typeof p === "object" && "techniqueSlug" in p && typeof (p as { techniqueSlug: unknown }).techniqueSlug === "string") {
						return (p as { techniqueSlug: string }).techniqueSlug;
					}
				}
			}
		}
		return null;
	})();


	// The main thread's own completion handling (#123/#124): the model's
	// session_complete wrap-up — shown inline in the session dialog itself —
	// is already the closer, so this doesn't fake a user message ("I


	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<Conversation instance={stickToBottom} className="flex-1 min-h-0">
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
					{transcriptLead}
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
								onOpenSession={(session) => {
									if (session.url) window.location.href = session.url;
								}}
								isSession={isSession}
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
								onOpenSession={(session) => {
									if (session.url) window.location.href = session.url;
								}}
								// Only this list, not `older` above: starting a session
								// is a real write now, and it carries the context the
								// card was written with — so a card paged in from days
								// ago would open a session grounded in a conversation
								// that has since moved on. Reopening a session that
								// already exists stays available up there
								// (`onOpenSession`), since that's a link, not a write.
								onStartSession={startSession}
								sessionStartPending={sessionStartPending || isBusy}
								onDismissOffer={dismissOffer}
								onSubmitDistress={submitDistress}
								isSession={isSession}
							/>
						</div>
					))}
					{topicProposed && !isBusy && currentThreadId.current && (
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

			<div className="mx-auto w-full container-narrow px-4">
				{genericError && (
					<div
						role="alert"
						className="mb-4 flex animate-in fade-in-0 slide-in-from-top-1 items-center justify-between gap-4 bg-destructive/5 px-4 py-3 text-sm duration-300"
					>
						<p className="text-balance">{genericError.message}</p>
						{/* Only where resending can actually work. The signed-out and
						    already-sent cases each name their own next step in the copy,
						    and a button that reruns the same doomed request beside it
						    just reads as the app not knowing what went wrong. */}
						{genericError.retryable && (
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
						)}
					</div>
				)}

				{/* Active skill banner */}
				{activeSkillSlug && (
					<ActiveSkillBanner
						techniqueSlug={activeSkillSlug}
						onDismiss={() => {
							sendMessage({ text: "Let's wrap up this skill practice." });
						}}
					/>
				)}

				{/* Quick skill suggestions bar when input is empty and no active skill */}
				{!activeSkillSlug && input.length === 0 && !awaitingChoice && !isBusy && (
					<div className="mb-2">
						<Suggestions className="py-0.5">
							<Suggestion
								suggestion="/thought-record"
								onClick={(s) => sendMessage({ text: s })}
								className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
							>
								/thought-record
							</Suggestion>
							<Suggestion
								suggestion="/grounding"
								onClick={(s) => sendMessage({ text: s })}
								className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
							>
								/grounding
							</Suggestion>
							<Suggestion
								suggestion="/breathing"
								onClick={(s) => sendMessage({ text: s })}
								className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
							>
								/breathing
							</Suggestion>
							<Suggestion
								suggestion="/stopp"
								onClick={(s) => sendMessage({ text: s })}
								className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
							>
								/stopp
							</Suggestion>
							<Suggestion
								suggestion="/tipp"
								onClick={(s) => sendMessage({ text: s })}
								className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
							>
								/tipp
							</Suggestion>
							<Suggestion
								suggestion="/values"
								onClick={(s) => sendMessage({ text: s })}
								className="text-xs font-mono h-7 border-primary/20 hover:border-primary/40"
							>
								/values
							</Suggestion>
							<Suggestion
								suggestion="/checkin"
								onClick={(s) => sendMessage({ text: s })}
								className="text-xs font-mono h-7 border-border/40 hover:border-border"
							>
								/checkin
							</Suggestion>
						</Suggestions>
					</div>
				)}

				<div className="relative">
					{input.startsWith("/") && (
						<SlashCommandMenu
							query={input}
							onSelect={(cmd) => {
								setInput("");
								sendMessage({ text: cmd });
							}}
							onClose={() => setInput("")}
						/>
					)}

					<PromptInput onSubmit={handlePromptSubmit}>
						<PromptInputBody>
							<PromptInputTextarea
								value={input}
								onChange={(e) => setInput(e.target.value)}
								placeholder={awaitingChoice ? "Pick an option above to carry on…" : placeholder}
								disabled={isBusy || awaitingChoice}
							/>
						</PromptInputBody>
						<PromptInputFooter>
							<PromptInputTools>
								<PromptInputButton
									key="slash-skills"
									disabled={isBusy || directActionPending || awaitingChoice}
									onClick={() => setInput(input.startsWith("/") ? "" : "/")}
									aria-label="Therapy Skills (/)"
									tooltip={{ content: "Therapy skills & commands (/)" }}
								>
									<Sparkles className="size-4 text-primary" />
								</PromptInputButton>
								{isSession ? (
									// None of the main-thread quick actions (goals, insights, ...)
									// exist inside a session — swap the row for the one action
									// that does: asking to end. This sends the request into the
									// conversation itself rather than closing the thread client-
									// side, so the model still gets to ask its closing question
									// (system-prompt.ts's "How this session ends") before calling
									// session_complete.
									<>
										<PromptInputButton
											size="sm"
											disabled={isBusy || awaitingChoice}
											onClick={requestEndSession}
											aria-label="End session"
										>
											End session
										</PromptInputButton>
										{!isProduction() && (
											<PromptInputButton
												size="sm"
												onClick={handleCopyDebugData}
												aria-label="Copy debug data"
												tooltip={{ content: "Copy thread ID, messages, and debug data to clipboard" }}
											>
												{hasCopiedDebug ? (
													<>
														<Check className="size-4 text-emerald-500" />
														<span>Copied</span>
													</>
												) : (
													<>
														<Bug className="size-4" />
														<span>Debug</span>
													</>
												)}
											</PromptInputButton>
										)}
									</>
								) : (
									// The quick-start row's actions, always reachable here (#118)
									// — so switching a technique or logging a check-in mid-
									// conversation is one tap, not a retyped message.
									QUICK_ACTIONS.map((action) => (
										<PromptInputButton
											key={action.label}
											disabled={isBusy || directActionPending || awaitingChoice}
											onClick={() => runQuickAction(action)}
											aria-label={action.label}
											tooltip={{ content: `${action.label} — ${action.description}` }}
										>
											<action.icon className="size-4" />
										</PromptInputButton>
									))
								)}
							</PromptInputTools>
							<PromptInputSubmit
								status={status}
								disabled={isBusy || awaitingChoice || input.trim().length === 0}
								aria-label="Send message"
							/>
						</PromptInputFooter>
					</PromptInput>
				</div>
				<p className="pt-2 pb-6 text-center text-xs text-muted-foreground">
					<AppName />{" "}can make mistakes. It isn&rsquo;t a substitute for care from a
					qualified professional.
				</p>
			</div>
		</div>
	);
}
