import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { UIMessage } from "ai";
import { consumePendingMessage } from "@/lib/pending-message";
import { consumePendingDirectAction, MAIN_NAV_ACTION_EVENT } from "@/lib/pending-direct-action";
import { consumePendingRetry } from "@/lib/pending-retry";
import { findSkill } from "./skills-registry";
import { upgradeRequiredFrom } from "./message-row";
import type { DirectQuickAction } from "./quick-action-cards";

export function useChatHandoffs({
	messages,
	setMessages,
	sendMessage,
	isBusy,
	currentThreadId,
	basePath = "/sessions",
	skipUrlRewrite = false,
	autoSendPendingMessage = false,
	autoSendInitialInput = false,
	initialInput,
	commitVisit,
	runDirectAction,
}: {
	messages: UIMessage[];
	setMessages: React.Dispatch<React.SetStateAction<UIMessage[]>>;
	sendMessage: (message: { text: string; metadata?: Record<string, unknown> }) => void;
	isBusy: boolean;
	currentThreadId: React.MutableRefObject<string | undefined>;
	basePath?: string;
	skipUrlRewrite?: boolean;
	autoSendPendingMessage?: boolean;
	autoSendInitialInput?: boolean;
	initialInput?: string;
	commitVisit: () => void;
	runDirectAction: (direct: DirectQuickAction, newTopic?: boolean) => void;
}) {
	const pathname = usePathname();
	const searchParams = useSearchParams();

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
	}, [messages, basePath, skipUrlRewrite, currentThreadId]);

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

	return { pathname, searchParams };
}
