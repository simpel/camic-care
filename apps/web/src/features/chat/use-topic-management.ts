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
	// The last reply whose verdict was read, so each is acted on once.
	const appliedTopicMetaRef = useRef<string | null>(null);
	// The user-turn count at which a proposal was last declined, so the next
	// few turns don't re-ask (see TOPIC_PROPOSAL_COOLDOWN_TURNS). A ref, and
	// so per-mount: the proposal it suppresses is itself ephemeral, and a
	// reload is a fair moment to let the question be asked once more.
	const declinedAtUserTurnRef = useRef<number | null>(null);

	// The verdict arrives on the finished reply's metadata. Raised as a question,
	// once per turn; nothing is marked until they say yes.
	useEffect(() => {
		const last = messages.at(-1);
		if (last?.role !== "assistant" || appliedTopicMetaRef.current === last.id) return;
		const proposed = (last.metadata as { topicShiftProposed?: boolean } | undefined)
			?.topicShiftProposed;
		if (proposed === undefined) return;
		appliedTopicMetaRef.current = last.id;
		const declinedAt = declinedAtUserTurnRef.current;
		const withinCooldown =
			declinedAt !== null && userTurnCount - declinedAt < TOPIC_PROPOSAL_COOLDOWN_TURNS;
		setTopicProposed(proposed && !withinCooldown);
	}, [messages, userTurnCount]);

	// Retract the card the moment anything new goes out, whichever path sent
	// it (composer, a choice button, a quick action, a direct action). Keying
	// on `status` rather than patching every send helper is what makes that
	// exhaustive — and it's what keeps "the newest user message" a safe target
	// for markTopicBoundary.
	useEffect(() => {
		if (status === "submitted") setTopicProposed(false);
	}, [status]);

	// Commits the boundary the card is offering, then marks the message locally
	// too, so the divider appears without a reload.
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

	const topicShiftIds = topicShiftIdsIn([...older, ...messages]);

	return {
		topicProposed,
		confirmNewTopic,
		declineNewTopic,
		topicShiftIds,
	};
}
