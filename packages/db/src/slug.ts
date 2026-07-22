const MAX_SLUG_TITLE_LENGTH = 50;

/** Lowercases, strips to [a-z0-9-], and collapses/trims hyphens. */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Builds a session slug for /you/sessions/{slug}: a readable prefix from the
 * title plus a suffix taken from the record's own (already-unique) id, so
 * collisions are practically impossible without needing a retry-on-conflict
 * loop — the `@unique` column constraint is a safety net, not a mechanism
 * this needs to actively defend against.
 */
export function buildSessionSlug(title: string, id: string): string {
  const base = slugify(title).slice(0, MAX_SLUG_TITLE_LENGTH) || "conversation";
  return `${base}-${id.slice(-8)}`;
}
