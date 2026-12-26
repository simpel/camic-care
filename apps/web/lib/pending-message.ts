/**
 * Carries what a signed-out visitor typed on the landing page to `/you`.
 * Signing in is a full trip away and back (an emailed link, or Google), so
 * `sessionStorage` is the only thing that survives it. Read once, by the main
 * chat, which sends it.
 */
const PENDING_MESSAGE_KEY = "camic:pending-message";

/** Does nothing when storage is unavailable: the chat just opens without it. */
export function stashPendingMessage(text: string): void {
	try {
		sessionStorage.setItem(PENDING_MESSAGE_KEY, text);
	} catch {
		// See above.
	}
}

/** Reads and clears it at once, so a second mount never sends it again. */
export function consumePendingMessage(): string | null {
	try {
		const text = sessionStorage.getItem(PENDING_MESSAGE_KEY);
		sessionStorage.removeItem(PENDING_MESSAGE_KEY);
		return text?.trim() || null;
	} catch {
		return null;
	}
}
