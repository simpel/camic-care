import "server-only";
import { prisma } from "@repo/db";
import type { Feature } from "./models";

/**
 * In-process cache of `Feature` -> `ModelPreset` resolution (issue #161,
 * part of #157's admin-configurable model presets), mirroring
 * `model-rate-cache.ts`'s shape (TTL, force-refresh, cold-start-warm,
 * background-refresh-on-stale-read) with two deliberate differences:
 *
 * - **1-minute TTL**, not 5 — this fronts data an admin edits interactively
 *   on `/admin/models` and expects to see land fast, not a once-a-day
 *   cron's output.
 * - **`ensureFeaturePresetCacheWarm` blocks unconditionally on a cold
 *   cache**, and runs *before* the model call rather than after. Unlike
 *   `ensureModelRateCacheWarm` (justified post-call, off the user-visible
 *   path), this gates which model actually gets called — but it's still one
 *   cheap, indexed, local Postgres read, not a live external call, so
 *   blocking here is cheap and correctness-preserving rather than a
 *   hot-path risk.
 *
 * `getModel()` in `models.ts` is the only reader — it awaits
 * `ensureFeaturePresetCacheWarm()` then does a synchronous map read, which
 * is what lets `getModel` become `async` without any feature call site ever
 * awaiting a live DB/Gateway round-trip.
 */

const CACHE_TTL_MS = 60_000;

export type CachedFeaturePreset = {
  presetId: string;
  gatewayModelId: string;
  marginPercent: number;
};

let cache: Map<Feature, CachedFeaturePreset> | null = null;
let defaultEntry: CachedFeaturePreset | null = null;
let cacheLoadedAt = 0;
let inFlightRefresh: Promise<void> | null = null;

async function loadFromDb(): Promise<{
  byFeature: Map<Feature, CachedFeaturePreset>;
  defaultEntry: CachedFeaturePreset | null;
}> {
  const [assignments, defaultPreset] = await Promise.all([
    prisma.featureModelAssignment.findMany({
      select: {
        feature: true,
        preset: { select: { id: true, gatewayModelId: true, marginPercent: true } },
      },
    }),
    prisma.modelPreset.findFirst({
      where: { isDefault: true },
      select: { id: true, gatewayModelId: true, marginPercent: true },
    }),
  ]);

  const byFeature = new Map<Feature, CachedFeaturePreset>();
  for (const row of assignments) {
    byFeature.set(row.feature as Feature, {
      presetId: row.preset.id,
      gatewayModelId: row.preset.gatewayModelId,
      marginPercent: row.preset.marginPercent,
    });
  }

  return {
    byFeature,
    defaultEntry: defaultPreset
      ? { presetId: defaultPreset.id, gatewayModelId: defaultPreset.gatewayModelId, marginPercent: defaultPreset.marginPercent }
      : null,
  };
}

/**
 * Forces a synchronous-from-the-caller's-view refresh — called by the
 * background stale-read kick below, and directly by `/admin/models`'s
 * preset/assignment save server actions right after their Prisma write
 * commits, so an admin sees their own edit take effect immediately rather
 * than waiting out the TTL. Concurrent callers share one in-flight fetch.
 */
export async function refreshFeaturePresetCache(): Promise<void> {
  if (!inFlightRefresh) {
    inFlightRefresh = loadFromDb()
      .then((loaded) => {
        cache = loaded.byFeature;
        defaultEntry = loaded.defaultEntry;
        cacheLoadedAt = Date.now();
      })
      .catch((err) => {
        // A failed refresh leaves the previous cache in place — a DB blip
        // must not turn into every feature suddenly routing to nothing.
        console.error("[ai] failed to refresh feature-preset cache — keeping the previous resolution", err);
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

/**
 * Awaits a first load when the cache has never been populated in this
 * process. This is the one place this cache deliberately blocks the
 * caller — see the file doc comment for why that's safe here. A merely
 * *stale* (not cold) cache never blocks; see `getCachedFeaturePreset` below.
 */
export async function ensureFeaturePresetCacheWarm(): Promise<void> {
  if (cache === null) await refreshFeaturePresetCache();
}

/**
 * Synchronous lookup for `getModel()`. Falls back to the default preset for
 * any `Feature` with no assignment row (sparse-by-design, per #160). Throws
 * only if the cache is warm but no default preset exists at all — an
 * invariant the migration seed and `/admin/models`'s "can't delete the
 * default preset" guard should make unreachable in practice; a caller
 * hitting this means that invariant broke, not a normal empty-state.
 */
export function getCachedFeaturePreset(feature: Feature): CachedFeaturePreset {
  if (cache === null || Date.now() - cacheLoadedAt > CACHE_TTL_MS) {
    // Fire-and-forget: answers from whatever's cached rather than waiting on
    // the DB, same as model-rate-cache.ts's getCachedRate. `ensureFeaturePresetCacheWarm`
    // is what actually blocks on a genuinely cold cache.
    void refreshFeaturePresetCache();
  }

  const resolved = cache?.get(feature) ?? defaultEntry;
  if (!resolved) {
    throw new Error(
      "[ai] no ModelPreset resolved for feature and no default preset exists — the feature-preset cache should never be empty once warm",
    );
  }
  return resolved;
}
