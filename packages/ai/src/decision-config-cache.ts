import "server-only";
import type { PolicyConfig, RetrievalConfig } from "@repo/db";
import { getPolicyConfig, getRetrievalConfig } from "@repo/db/queries";

/**
 * In-process cache over the decision layer's two config rows.
 *
 * Both are single rows read on every main-thread turn, so this mirrors
 * `feature-preset-cache.ts` exactly — and, deliberately, the semantics of the
 * cache it replaces:
 *
 * - A cold read **blocks**. These decide what happens on this turn, so serving
 *   a guess would be worse than waiting.
 * - A stale read answers immediately and refreshes in the background.
 * - A failed refresh **keeps the previous values**. A database blip must not
 *   silently change the decision layer's behaviour in either direction.
 * - A genuinely cold failure **throws**, and the caller decides the fail
 *   direction. Every alternative is worse: permissive defaults would act on no
 *   evidence, restrictive ones would silently disable the feature. The turn
 *   then records itself as unavailable with `policy_unavailable`, which is a
 *   visible, countable state rather than an absence.
 */

const CACHE_TTL_MS = 60_000;

export type DecisionConfig = {
  policy: PolicyConfig;
  retrieval: RetrievalConfig;
};

let cache: DecisionConfig | null = null;
let cacheLoadedAt = 0;
let inFlight: Promise<DecisionConfig> | null = null;

async function load(): Promise<DecisionConfig> {
  const [policy, retrieval] = await Promise.all([getPolicyConfig(), getRetrievalConfig()]);
  return { policy, retrieval };
}

/** Refreshes both rows, single-flighted. Called directly by anything that
 * writes one of them, so an operator's own change lands before the TTL would
 * otherwise show it. */
export async function refreshDecisionConfig(): Promise<DecisionConfig> {
  if (inFlight) return inFlight;
  inFlight = load()
    .then((next) => {
      cache = next;
      cacheLoadedAt = Date.now();
      return next;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export async function getDecisionConfigCached(): Promise<DecisionConfig> {
  const fresh = cache !== null && Date.now() - cacheLoadedAt < CACHE_TTL_MS;
  if (fresh && cache) return cache;
  if (cache) {
    // Stale but usable: answer now, refresh behind. A failed refresh leaves the
    // previous values in place by construction, since `cache` is only ever
    // reassigned on success.
    void refreshDecisionConfig().catch((err: unknown) => {
      console.error("[jitai] decision config refresh failed — keeping previous values", err);
    });
    return cache;
  }
  return refreshDecisionConfig();
}
