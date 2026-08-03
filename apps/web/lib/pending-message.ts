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

/** Stash `text` before handing off to sign-in. Silently no-ops if storage is
 * unavailable (private browsing, disabled storage) — losing the stash just
 * means the composer arrives empty after sign-in, not a crash. */
export function stashPendingMessage(text: string): void {
	try {
		sessionStorage.setItem(PENDING_MESSAGE_KEY, text);
	} catch {
		// See above.
	}
}

/** Reads and clears the stashed message, if any. Clearing happens
 * immediately so a later mount (e.g. a second effect run, or navigating back
 * to `/`) never replays it. */
export function consumePendingMessage(): string | null {
	try {
		const value = sessionStorage.getItem(PENDING_MESSAGE_KEY);
		if (value !== null) sessionStorage.removeItem(PENDING_MESSAGE_KEY);
		return value;
	} catch {
		return null;
	}
}
