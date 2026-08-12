/**
 * Carries a visitor's typed message from the `/` landing composer to `/you`,
 * the active-thread surface. For a logged-in visitor that's a plain
 * navigation; for a logged-out one it also crosses the sign-in round trip
 * (#118) — magic-link (email click) and Google (OAuth redirect) both
 * involve a full navigation away and back, so in-memory React state can't
 * survive it, `sessionStorage` is the only thing that does. Stashed right
 * before the navigation/`authClient.signIn.*` call on the landing composer;
 * consumed exactly once by `/you`'s own mount effect — including on a brand
 * new account, where what lands in the thread is the intake conversation.
 */
const PENDING_MESSAGE_KEY = "camic:pending-message";

export type PendingMessage = {
	text: string;
	/** True for a quick-action card's canned message (e.g. "Suggest a
	 * technique") — sent to the model like any other turn, but not rendered
	 * as a user chat bubble on arrival, since the user didn't actually type
	 * it. Omitted (falsy) for real typed composer text. */
	hidden?: boolean;
};

/** Stash a message before handing off to sign-in. Silently no-ops if storage
 * is unavailable (private browsing, disabled storage) — losing the stash
 * just means the composer arrives empty after sign-in, not a crash. */
export function stashPendingMessage(message: PendingMessage): void {
	try {
		sessionStorage.setItem(PENDING_MESSAGE_KEY, JSON.stringify(message));
	} catch {
		// See above.
	}
}

/** Reads and clears the stashed message, if any. Clearing happens
 * immediately so a later mount (e.g. a second effect run, or navigating back
 * to `/`) never replays it. */
export function consumePendingMessage(): PendingMessage | null {
	try {
		const value = sessionStorage.getItem(PENDING_MESSAGE_KEY);
		if (value === null) return null;
		sessionStorage.removeItem(PENDING_MESSAGE_KEY);
		return JSON.parse(value) as PendingMessage;
	} catch {
		return null;
	}
}
