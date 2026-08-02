/**
 * Carries a logged-out visitor's typed message across the sign-in round trip
 * (#118). Both magic-link (email click) and Google (OAuth redirect) involve a
 * full navigation away and back, so in-memory React state can't survive it —
 * `sessionStorage` is the only thing that does. Stashed right before
 * `authClient.signIn.*` is called on the homepage composer; consumed exactly
 * once by the main thread's mount effect (`/you/session`), whether or not
 * onboarding ran in between. `callbackURL` always resolves to `/you` (the
 * dashboard, unchanged from today's sign-in flow), so `/you` itself peeks
 * for a pending message on mount and bounces straight to `/you/session`
 * without consuming it — the session page's own mount effect is the one and
 * only consumer.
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

/** Non-destructive check used by `/you`'s dashboard to decide whether to
 * redirect into `/you/session` instead of rendering itself. */
export function hasPendingMessage(): boolean {
	try {
		return sessionStorage.getItem(PENDING_MESSAGE_KEY) !== null;
	} catch {
		return false;
	}
}

/** Reads and clears the stashed message, if any. Clearing happens
 * immediately so a later mount (e.g. a second effect run, or navigating back
 * to /you/session) never replays it. */
export function consumePendingMessage(): string | null {
	try {
		const value = sessionStorage.getItem(PENDING_MESSAGE_KEY);
		if (value !== null) sessionStorage.removeItem(PENDING_MESSAGE_KEY);
		return value;
	} catch {
		return null;
	}
}
