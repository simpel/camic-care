const MAX_SLUG_TITLE_LENGTH = 50;

export const THREAD_TITLE_MAX_LENGTH = 60;

/** Truncates free text (e.g. a user message) into a short thread title. */
export function truncateThreadTitle(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= THREAD_TITLE_MAX_LENGTH) return trimmed;
  return `${trimmed.slice(0, THREAD_TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}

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
