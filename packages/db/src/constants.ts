// Standalone, Prisma-free constants — safe to import from client components.
// Anything in `./index` or `./queries` constructs a PrismaClient (Node-only
// `pg` driver: fs/net/tls/dns) at module load, so a "use client" component
// must never import from those, even for a plain numeric constant. This file
// has no such import, so it can be shared by both server and client code.

export const MIN_MOOD_RATING = 1;
export const MAX_MOOD_RATING = 10;

/**
 * The distress scale used by `PracticeRating` — the reading taken at the start
 * and end of a practice session.
 *
 * **This runs the opposite way to `MIN_MOOD_RATING`/`MAX_MOOD_RATING`.** A mood
 * rating is 1-10 where higher is better. Distress is 0-10 where higher is
 * *worse*, following the SUDS convention the exercise widgets already use, and
 * starting at 0 because "none at all" is a real and meaningful answer where a
 * mood of 0 is not.
 *
 * The two scales meet in exactly one place — `relief()` below — and nowhere
 * else. That is deliberate: a sign error in an outcome measure is invisible
 * until something has been learning the inverse of what happened.
 */
export const MIN_DISTRESS = 0;
export const MAX_DISTRESS = 10;

/**
 * How much a practice session brought distress down, on the 0-10 scale.
 * Positive means it helped; negative means it got worse, which is a real
 * outcome and is deliberately *not* clamped away here — a technique that
 * reliably makes things worse is the single most important thing this
 * measurement could ever tell us, and clamping at the source would hide it.
 * Callers that need a bounded signal (a reward term, a progress bar) clamp at
 * their own edge, where the choice is visible.
 *
 * Null whenever either reading is missing — a session abandoned before the
 * closing question, or one where it was asked and waved away. Missing is never
 * zero: zero is "no change", which is a measurement, and treating an absent
 * reading as one would quietly average real nothings in with unknowns.
 */
export function relief(
  pre: number | null | undefined,
  post: number | null | undefined,
): number | null {
  if (pre === null || pre === undefined) return null;
  if (post === null || post === undefined) return null;
  return pre - post;
}

/**
 * Check-in tags are stored exactly as they were generated or supplied, and
 * that raw form is not always something to put in front of a person: a
 * generated vocabulary or an MCP client can hand us slug-shaped strings like
 * `sleep_troubles`, which then render as chips reading "sleep_troubles".
 * These two helpers are the display layer for that — storage stays the raw
 * string (it's what `assertTagsAllowed` validates against and what the
 * tag-correlation grouping keys on), and only the label a human reads is
 * de-slugged.
 *
 * `formatTagPhrase` is the mid-sentence form, for prose ("check-ins
 * mentioning sleep troubles"); `formatTagLabel` is the standalone form, for
 * a chip or a badge ("Sleep troubles").
 *
 * Only underscores are treated as slug separators. Hyphens are left alone:
 * they're just as likely to be part of the words themselves ("work-life
 * balance", "self-care") as a separator, and mangling those is worse than
 * leaving the occasional kebab-case tag with its hyphen.
 */
export function formatTagPhrase(tag: string): string {
  return tag
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatTagLabel(tag: string): string {
	const phrase = formatTagPhrase(tag);
	return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}
