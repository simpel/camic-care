import { getTechniqueSearchPolicy, searchTechniques } from "@repo/db/queries";
import { formatTagPhrase } from "@repo/db/constants";
import { embedQuery } from "@repo/ai/technique-embedding";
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
 * invites/detect.ts) to one catalog technique, the same `searchTechniques`
 * semantic match the techniques_search chat tool uses. This is a retrieval
 * step, not a decision — *whether* to invite someone stays pure code
 * (`detect.ts`'s `computeEarlyWarning`/`computeTagCorrelations`, per
 * docs/decisions/checkin-vs-session.md: only a pattern the check-ins
 * themselves produced may ask for a session, never a model's judgment).
 * Embedding the query text here does make one small, ungated model call
 * (see `@repo/ai/technique-embedding` — a bounded, schema-free lookup, not
 * open-ended reasoning about the user), but it only ever points at *a*
 * reasonable technique; it never decides whether the invite fires at all.
 * `tag_correlation` searches on the tag's human phrase (the same de-slugged
 * form the email/opener copy already quotes back); `early_warning` searches
 * on a fixed grounding query, since there's no single tag to key off.
 *
 * Returns `null` when nothing matches closely enough — the session-invites
 * cron (route.tsx) stores that as `SessionInvite.techniqueId: null`, and
 * the click route degrades to the old ?invite= main-thread greeting rather
 * than guessing a technique.
 */
export async function resolveInviteTechnique(pattern: DetectedPattern): Promise<InviteTechniqueMatch | null> {
  const query = pattern.kind === "early_warning" ? EARLY_WARNING_QUERY : formatTagPhrase(pattern.tag);
  const [queryEmbedding, policy] = await Promise.all([embedQuery(query), getTechniqueSearchPolicy()]);

  // `proactive: true`, and this is the surface where it matters most. An invite
  // is an email to someone who hasn't opened the app in over a week, chosen
  // from a check-in tag correlation they never asked to be acted on — the most
  // unsolicited thing the product does. Emailing a dormant user an invitation
  // to write about a trauma, matched off a tag, is precisely the harm
  // `Technique.proactiveTier` exists to prevent.
  const results = await searchTechniques({ queryEmbedding, policy, proactive: true });
  const top = results[0];
  if (!top) return null;
  return { id: top.id, slug: top.slug, name: top.name };
}
