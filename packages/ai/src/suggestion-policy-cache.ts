import "server-only";
import type { SuggestionPolicy } from "@repo/db";
import { getSuggestionPolicy } from "@repo/db/queries";

/**
 * In-process cache of the single `SuggestionPolicy` row, mirroring
 * `feature-preset-cache.ts`'s shape (TTL, force-refresh, cold-start-warm,
 * background-refresh-on-stale-read) for the same reason: this fronts data an
 * admin edits interactively on `/admin/suggestions` and expects to see land
 * fast, and it's read on every single chat turn.
 *
 * Reading it per turn would be one indexed local read, so the cache isn't
 * really about cost — it's about not adding a database round-trip to the
 * critical path of a user's reply for a row that changes a few times a month.
 *
 * The cold read blocks, like `ensureFeaturePresetCacheWarm`: the policy decides
 * whether the gate fires at all, and answering "no" because a cache hadn't
 * warmed yet would silently suppress the feature on a process's first turn.
 */

const CACHE_TTL_MS = 60_000;

let cache: SuggestionPolicy | null = null;
let cacheLoadedAt = 0;
let inFlightRefresh: Promise<void> | null = null;

/**
 * Forces a refresh. Called by the background stale-read kick below, and
 * directly by `/admin/suggestions`' save route right after its Prisma write
 * commits, so an admin sees their own threshold change take effect on the next
 * turn rather than waiting out the TTL — which matters here more than it does
 * for presets, because the way you tune this is by changing a number and
 * watching what the next few conversations do.
 */
export async function refreshSuggestionPolicyCache(): Promise<void> {
  if (!inFlightRefresh) {
    inFlightRefresh = getSuggestionPolicy()
      .then((policy) => {
        cache = policy;
        cacheLoadedAt = Date.now();
      })
      .catch((err) => {
        // A failed refresh keeps the previous policy. A DB blip must not
        // silently change the gate's behaviour in either direction.
        console.error(
          "[ai] failed to refresh suggestion-policy cache — keeping the previous policy",
          err,
        );
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

/**
 * The current policy. Blocks only on a genuinely cold cache; a merely stale one
 * answers immediately and refreshes in the background.
 *
 * Throws if the row can't be loaded at all on a cold start. That's deliberate:
 * every alternative is worse. Defaulting to permissive thresholds would offer
 * techniques on no evidence; defaulting to restrictive ones would silently
 * disable the feature. The caller (`execute.ts`) catches this and fails the
 * gate closed for that one turn, which is a bounded, logged outcome rather than
 * a guess baked in here.
 */
export async function getSuggestionPolicyCached(): Promise<SuggestionPolicy> {
  if (cache === null) {
    await refreshSuggestionPolicyCache();
  } else if (Date.now() - cacheLoadedAt > CACHE_TTL_MS) {
    // Fire-and-forget, same as feature-preset-cache's stale-read path: answer
    // from what's cached rather than making the person's turn wait.
    void refreshSuggestionPolicyCache();
  }

  if (cache === null) {
    throw new Error("[ai] suggestion policy unavailable — cannot evaluate the suggestion gate");
  }
  return cache;
}
