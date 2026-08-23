import type { UIMessage } from "ai";

/**
 * The turn the app sends on the user's behalf the instant a fresh session
 * opens, so the session starts as a conversation rather than as a message
 * sitting there waiting to be answered.
 *
 * A session's first message is the assistant's persisted opener
 * (`techniqueSessionOpener`, @repo/db) — instant, no fetch, already on screen
 * when the dialog appears. What it never was is a *turn*: nothing was
 * thinking, nothing was coming, and the next move belonged entirely to
 * someone who had just tapped a button. This is that tap, relayed: the model
 * answers it with the session's real opening (a sentence on what they're
 * about to do plus a `present_choices` card of ways in — see
 * `buildSessionSystemPrompt`'s "Opening this session"), which streams in
 * under a thinking indicator like any other reply.
 *
 * Deliberately a plain, generic phrase. It is relayed to the model as a user
 * turn — there is no other role a client can send — and the session prompt
 * tells it to read a short generic "let's begin" as the app announcing a tap,
 * not as words the person chose. Anything more specific would put claims in
 * their mouth.
 */
export const SESSION_KICKOFF_MESSAGE = "Let's begin.";

/**
 * Whether a message is the kickoff above, and so renders as nothing at all
 * (message-row.tsx) — the user never typed it, and a bubble for it would read
 * as if they had.
 *
 * Matched on the persisted text rather than on `metadata.hidden`, which is
 * what `sendHiddenMessage`'s quick actions use: metadata isn't persisted
 * (execute.ts stores `parts` only), so a hidden flag lasts exactly as long as
 * the tab that set it, and a session reopened tomorrow would show a user
 * bubble nobody wrote. The text is stored, so this holds for good.
 *
 * Scoped to session threads by its only caller, and to a `user` message here,
 * so the identical sentence typed by hand in the main thread still renders —
 * inside a session it would be indistinguishable from the kickoff anyway, and
 * hiding a real message is the lesser harm of the two.
 */
export function isSessionKickoff(message: UIMessage): boolean {
	if (message.role !== "user") return false;
	const parts = message.parts.filter((part) => part.type === "text");
	if (parts.length !== 1) return false;
	return parts[0]!.text.trim() === SESSION_KICKOFF_MESSAGE;
}
