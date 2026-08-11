import { searchTechniques } from "@repo/db/queries";
import { formatTagPhrase } from "@repo/db/constants";
import type { DetectedPattern } from "./detect";

/** Just enough to link a `SessionInvite` to its matched technique — the
 * caller (route.tsx) only ever reads `.id`. */
export type InviteTechniqueMatch = { id: string; slug: string; name: string };

/** Fixed query for an `early_warning` pattern — a broad mood dip has no
 * single tag to search on, so this names a generally-steadying technique
 * rather than guessing at a specific concern. "5-4-3-2-1 Grounding" is the
 * catalog technique this is written to surface. */
const EARLY_WARNING_QUERY = "grounding";

/**
 * Matches a detected check-in pattern (apps/web/app/api/cron/session-
 * invites/detect.ts) to one catalog technique, the same pure-code
 * `searchTechniques` fuzzy match the techniques_search chat tool uses —
 * never an LLM call, since this only needs to point at *a* reasonable
 * technique, not write anything a user reads. `tag_correlation` searches
 * on the tag's human phrase (the same de-slugged form the email/opener
 * copy already quotes back); `early_warning` searches on a fixed grounding
 * query, since there's no single tag to key off.
 *
 * Returns `null` when nothing matches closely enough — the session-invites
 * cron (route.tsx) stores that as `SessionInvite.techniqueId: null`, and
 * the click route degrades to the old ?invite= main-thread greeting rather
 * than guessing a technique.
 */
export async function resolveInviteTechnique(pattern: DetectedPattern): Promise<InviteTechniqueMatch | null> {
  const query = pattern.kind === "early_warning" ? EARLY_WARNING_QUERY : formatTagPhrase(pattern.tag);
  const results = await searchTechniques({ query });
  const top = results[0];
  if (!top) return null;
  return { id: top.id, slug: top.slug, name: top.name };
}
