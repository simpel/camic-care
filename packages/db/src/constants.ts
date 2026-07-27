// Standalone, Prisma-free constants — safe to import from client components.
// Anything in `./index` or `./queries` constructs a PrismaClient (Node-only
// `pg` driver: fs/net/tls/dns) at module load, so a "use client" component
// must never import from those, even for a plain numeric constant. This file
// has no such import, so it can be shared by both server and client code.

export const MIN_MOOD_RATING = 1;
export const MAX_MOOD_RATING = 10;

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
