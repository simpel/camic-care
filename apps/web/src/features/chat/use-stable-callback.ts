import { useCallback, useRef } from "react";

/**
 * Gives a handler a referentially stable identity while always calling the
 * newest version of it.
 *
 * **Why this exists.** Every handler `useChatActions` returns is a plain
 * function declaration, so it was a new value on every render. During a
 * streamed reply `useChat` re-renders on each token, which meant every row in
 * the transcript received new `onSelectOption`/`onStartSession`/… props and
 * re-rendered too — including hundreds of paged-in scrollback rows whose
 * content had not changed, each re-parsing its markdown through `Streamdown`.
 * `memo` on the row cannot help while its props change identity every render,
 * so this is the half that makes that memo hold.
 *
 * Same "ref holds the latest closure" shape `use-chat-handoffs.ts` already
 * uses by hand for its `MAIN_NAV_ACTION_EVENT` listener, generalized so it
 * doesn't have to be rewritten per handler. Assigning during render is
 * deliberate and is what keeps the callee current — the returned function is
 * never called during render, only from an event handler or an effect, so it
 * always sees the committed value.
 *
 * Not a substitute for `useCallback` with real dependencies: use this for
 * event handlers, never for a value another hook's dependency array is meant
 * to react to, since by design this never changes and so never retriggers
 * anything.
 */
export function useStableCallback<Args extends unknown[], Result>(
	fn: (...args: Args) => Result,
): (...args: Args) => Result {
	const ref = useRef(fn);
	ref.current = fn;
	return useCallback((...args: Args) => ref.current(...args), []);
}
