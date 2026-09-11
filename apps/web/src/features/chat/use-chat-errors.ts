import { useEffect } from "react";
import type { UIMessage } from "ai";
import { toast } from "sonner";
import { stashPendingRetry } from "@/lib/pending-retry";
import { chatError, parseChatErrorBody } from "./chat-errors";

export type ChatErrorInfo =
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
export function parseError(error: Error): ChatErrorInfo {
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

/** Fired when a send turns out to be a duplicate of an already-persisted
 * turn (see `parseError`'s `"duplicate"` case) — stable so a second 409 in
 * a row (e.g. a stuck "Try again") replaces the toast rather than stacking. */
const DUPLICATE_TURN_TOAST = "duplicate-turn";

export function useChatErrors({
	error,
	clearError,
	setMessages,
	pathname,
	messages,
}: {
	error: Error | undefined;
	clearError: () => void;
	setMessages: React.Dispatch<React.SetStateAction<UIMessage[]>>;
	pathname: string;
	messages: UIMessage[];
}) {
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

	const errorInfo = error ? parseError(error) : null;
	const genericError = errorInfo?.kind === "generic" ? errorInfo : null;

	return { errorInfo, genericError };
}
