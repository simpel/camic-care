import { differenceInCalendarDays, formatDistanceToNow } from "date-fns";

/**
 * Date formatting shared by the chat cards, with **no `"use client"`
 * directive** — which is the entire reason this file exists separately from
 * `chat-card.tsx`.
 *
 * These are pure functions of a string. Nothing about them is client-side; they
 * lived in `chat-card.tsx` only because that is where the cards that use them
 * live, and that file is `"use client"`. A directive applies to every export in
 * a module, so `shortDate` became a *client reference*: importable from a
 * server component, and throwing at render time the moment one called it —
 *
 *     Error: Attempted to call shortDate() from the server but shortDate is on
 *     the client. It's not possible to invoke a client function from the
 *     server, it can only be rendered as a Component or passed to props of a
 *     Client Component.
 *
 * That is not a hypothetical. `/admin/decisions` is three server components
 * deep in read-only tables, all four of whose date cells called `shortDate`,
 * and the page threw on every load in production. It builds cleanly — the
 * boundary is only enforced at runtime — and it type-checks, so nothing short
 * of loading the page catches it.
 *
 * Same class of problem as `@repo/ai/insights/kinds` and
 * `@repo/ai/admin-image`, and the same fix: when a marked module holds
 * something with no reason to be marked, the something moves out rather than
 * every caller working around it.
 *
 * **`packages/ui/src/chat-cards/index.ts` must re-export these from here, not
 * through `chat-card.tsx`.** Re-exporting a directive-free function through a
 * `"use client"` module makes it a client reference again, which would restore
 * the bug while looking fixed.
 */

/** Formats an ISO date into relative time (e.g. "2 hours ago", "3 days ago").
 *
 * Returns the input unchanged when it will not parse, and an em dash for
 * nothing at all — a card showing "Invalid Date" is worse than one showing the
 * string it was given. */
export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return formatDistanceToNow(date, { addSuffix: true });
}

export function shortDate(iso: string): string {
  return relativeTime(iso);
}

/** Whole calendar days from now until `iso`, floored at 0 for a date already
 * passed. */
export function daysUntil(iso: string): number {
  return Math.max(0, differenceInCalendarDays(new Date(iso), new Date()));
}
