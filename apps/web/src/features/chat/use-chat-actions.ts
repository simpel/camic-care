import { useRef, useState } from "react";
import { useStableCallback } from "./use-stable-callback";
import type { UIMessage } from "ai";
import { toast } from "sonner";
import { touchVisit } from "@/lib/visit-session";
import { findSkill } from "./skills-registry";
import { QUICK_ACTIONS, type DirectQuickAction } from "./quick-action-cards";
import {
	blockingChoiceIn,
	type DistressSubmission,
} from "./message-row";
import type { SessionStartRequest } from "@repo/ui/chat-cards";

/** Its counterpart at the other end: one id for the start flow, so tapping
 * two start buttons in a row replaces the toast instead of stacking two. */
const SESSION_START_TOAST = "session-start";

export function useChatActions({
	messages,
	setMessages,
	sendMessage,
	isBusy,
	trackVisit,
	sessionStartPending = false,
}: {
	messages: UIMessage[];
	setMessages: React.Dispatch<React.SetStateAction<UIMessage[]>>;
	sendMessage: (message: { text: string; metadata?: Record<string, unknown> }) => void;
	isBusy: boolean;
	trackVisit?: boolean;
	sessionStartPending?: boolean;
}) {
	// Renews the visit's idle-timer cookie the moment a new message goes out
	// — called from submit() and selectOption(), i.e. every path that puts a
	// user message on the wire.
	function commitVisit() {
		if (trackVisit) touchVisit();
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
					if (
						p &&
						typeof p === "object" &&
						"techniqueSlug" in p &&
						typeof (p as { techniqueSlug: unknown }).techniqueSlug === "string"
					) {
						return (p as { techniqueSlug: string }).techniqueSlug;
					}
				}
			}
		}
		return null;
	})();

	// A live question holds the conversation until it's answered: the composer
	// and the quick actions are disabled, so the only way on is one of the
	// card's own options. That's never a dead end — every real question draws
	// CHOICE_OPT_OUT_LABEL as its last row, which releases the lock and tells
	// the model to keep talking rather than press for an answer.
	const blockingChoice = blockingChoiceIn(messages);
	const awaitingChoice = blockingChoice !== null && !isBusy;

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

	// Every handler above is re-created each render, and `useChat` re-renders
	// on every streamed token — so handed down raw they invalidated the props
	// of every row in the transcript on each token. Stabilized here, at the one
	// place they leave this hook, rather than by rewriting each declaration
	// into a `useCallback` with its own dependency list. See
	// `use-stable-callback.ts` for why that is safe for event handlers.
	return {
		commitVisit: useStableCallback(commitVisit),
		selectOption: useStableCallback(selectOption),
		sendHiddenMessage: useStableCallback(sendHiddenMessage),
		sendDirectMessage: useStableCallback(sendDirectMessage),
		directActionPending,
		runDirectAction: useStableCallback(runDirectAction),
		runQuickAction: useStableCallback(runQuickAction),
		startSession: useStableCallback(startSession),
		dismissOffer: useStableCallback(dismissOffer),
		submitDistress: useStableCallback(submitDistress),
		activeSkillSlug,
		awaitingChoice,
		lastWasTruncated,
	};
}
