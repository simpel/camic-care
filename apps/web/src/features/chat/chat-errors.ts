/**
 * The one place a failed chat turn becomes a sentence.
 *
 * Two rules hold this together, and the error banner is wrong
 * without both:
 *
 * 1. **The wire only ever carries a code.** `/api/chat` answers every failure
 *    with `{ error: <code> }` — including the mid-stream case, where the AI
 *    SDK's `toUIMessageStreamResponse({ onError })` decides what a broken
 *    stream tells the client. Codes travel; server strings don't. The SDK's
 *    own default for that hook is the string `"An error occurred."`, which is
 *    exactly the banner this module exists to stop.
 * 2. **The client renders copy from this table, never a string off the wire.**
 *    `useChat` puts the raw response body into `error.message` for any non-OK
 *    response, so rendering `error.message` publishes whatever the server (or
 *    a proxy, or a gateway timeout page) happened to write — a stack frame, a
 *    query, an internal hostname. An unrecognized code resolves to the
 *    fallback below instead of being shown.
 *
 * So: a user always gets a sentence they can act on, and never a detail about
 * how this app is built.
 *
 * `usage_limit` is deliberately absent. It's a 402 the thread answers with an
 * upgrade card rather than a banner (see `use-chat-errors.ts`), so
 * it carries its own fields and its own copy, and never resolves through here.
 */

export const CHAT_ERROR_CODES = [
  "unauthorized",
  "bad_request",
  "not_found",
  "duplicate",
  "session_closed",
  "server_error",
  "turn_failed",
] as const;

export type ChatErrorCode = (typeof CHAT_ERROR_CODES)[number];

/**
 * What each failure says, and whether resending is the move.
 *
 * `retryable` is why this is a table and not a lookup of strings: the banner
 * carries a "Try again" button, and offering it beside "Refresh the page to
 * sign back in" tells the user to do the one thing that cannot work. Every
 * message names a next step, and the button only appears when that step is
 * the button.
 */
const CHAT_ERRORS: Record<ChatErrorCode, { message: string; retryable: boolean }> = {
  unauthorized: {
    message: "You've been signed out. Refresh the page to sign back in.",
    retryable: false,
  },
  bad_request: {
    message: "Couldn't send that message. Refresh the page and try again.",
    retryable: false,
  },
  not_found: {
    message: "Couldn't find this conversation. Start a new one to keep going.",
    retryable: false,
  },
  duplicate: {
    message: "That message is already on the thread. Refresh to see the reply.",
    retryable: false,
  },
  session_closed: {
    message: "This session has ended. Start a new one from the technique's page.",
    retryable: false,
  },
  server_error: {
    message: "Couldn't send that message. Try again in a moment.",
    retryable: true,
  },
  turn_failed: {
    message: "The reply stopped before it finished. Try again.",
    retryable: true,
  },
};

/**
 * For everything that never came from `/api/chat` at all: a dropped
 * connection, a proxy's own error page, a platform timeout past
 * `maxDuration`. None of those carry a code, and none of their bodies are
 * safe to show — but all of them are worth one more attempt.
 */
const FALLBACK_CHAT_ERROR = {
  message: "Couldn't reach the server. Check your connection and try again.",
  retryable: true,
} as const;

function isChatErrorCode(value: unknown): value is ChatErrorCode {
  return (CHAT_ERROR_CODES as readonly unknown[]).includes(value);
}

/** Resolve a code to its copy, falling back for anything unrecognized. */
export function chatError(code: unknown): { message: string; retryable: boolean } {
  return isChatErrorCode(code) ? CHAT_ERRORS[code] : FALLBACK_CHAT_ERROR;
}

/**
 * Read a code out of whatever `useChat` handed us as `error.message` — a JSON
 * body for a non-OK response from `/api/chat`, a JSON `errorText` for a
 * stream that broke mid-flight, or something else entirely.
 *
 * Returns the parsed body too, since the `usage_limit` case carries fields
 * (`periodEnd`, `currentPlanCredits`) the upgrade card needs.
 */
export function parseChatErrorBody(message: string): {
  code: string | undefined;
  body: Record<string, unknown> | null;
} {
  try {
    const parsed: unknown = JSON.parse(message);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const body = parsed as Record<string, unknown>;
      return { code: typeof body.error === "string" ? body.error : undefined, body };
    }
  } catch {
    // Not a JSON body — a network failure, a proxy page, a timeout. Falls
    // through to the fallback sentence rather than being echoed on screen.
  }
  return { code: undefined, body: null };
}
