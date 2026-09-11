import { useEffect, useRef, useState } from "react";
import type { UIMessage } from "ai";
import { topicShiftIdsIn } from "./thread-history";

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

export function useTopicManagement({
	messages,
	setMessages,
	status,
	currentThreadId,
	older,
	userTurnCount,
}: {
	messages: UIMessage[];
	setMessages: React.Dispatch<React.SetStateAction<UIMessage[]>>;
	status: string;
	currentThreadId: React.RefObject<string | undefined>;
	older: UIMessage[];
	userTurnCount: number;
}) {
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

	return {
		topicProposed,
		confirmNewTopic,
		declineNewTopic,
		topicShiftIds,
	};
}
