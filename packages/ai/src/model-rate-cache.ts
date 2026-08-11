import "server-only";
import { prisma } from "@repo/db";

/**
 * In-process cache of `ModelRate` (Phase 6, docs/plans/credit-metering-hardening.md)
 * fronting the DB read `model-pricing.ts`'s `usageCost` needs on every metered
 * call.
 *
 * `usageCost` runs inline inside `run-llm.ts`'s `recordUsage`, on the hot
 * path of every LLM call this app makes — a `SELECT` per call there is a
 * real, avoidable cost multiplied by call volume, not a one-off. But the
 * rate it would be reading barely moves: it only changes once a day, when
 * the reconciliation cron runs, and only for models with enough traffic to
 * clear its minimum-sample guardrail. Reading it fresh every call buys
 * accuracy this data doesn't need at a price the hot path shouldn't pay.
 *
 * So instead of making `usageCost` async (which would ripple `await` through
 * every call site — `recordUsage`, and everything that calls `usageCost` in
 * tests — for a number that's usually unchanged from the last read), this
 * keeps `usageCost` synchronous and fronts the DB with a whole-table cache
 * refreshed on a short TTL. `getCachedRate` never blocks: it returns
 * whatever is currently cached (possibly nothing, on a cold instance) and,
 * if the cache is stale, kicks a refresh in the background for the *next*
 * call to benefit from — never the one that triggered it. A serverless
 * instance's first few calls after a cold start therefore price at the code
 * seed (`MODEL_PRICES`) rather than an observed rate; that's bounded,
 * self-correcting staleness (the next warm call, or worst case the next
 * reconciliation cron run, catches it up), never a wrong-forever state, and
 * never wrong in the dangerous direction — `MODEL_PRICES` is a real, sane
 * list price, not a zero or a guess.
 */

/** How long a cached rate is trusted before a background refresh is due.
 * Short enough that an applied calibration (daily cron) reaches every warm
 * instance well within the same day; long enough that steady-state DB load
 * from this cache is "once per TTL per warm instance", not "once per call". */
const CACHE_TTL_MS = 5 * 60_000;

export type CachedRate = {
  input: number;
  cachedInput?: number;
  output: number;
};

let cache: Map<string, CachedRate> | null = null;
let cacheLoadedAt = 0;
let inFlightRefresh: Promise<void> | null = null;

async function loadFromDb(): Promise<Map<string, CachedRate>> {
  const rows = await prisma.modelRate.findMany({
    select: { model: true, input: true, cachedInput: true, output: true },
  });
  return new Map(
    rows.map((row) => [
      row.model,
      { input: row.input, cachedInput: row.cachedInput ?? undefined, output: row.output },
    ]),
  );
}

/**
 * Forces a synchronous-from-the-caller's-view refresh of the cache — used by
 * the reconciliation cron right after it writes new rates (so the run that
 * just calibrated a model doesn't have to wait out the TTL to see its own
 * write), and by tests, which need a deterministic point to assert the cache
 * reflects a given DB state rather than racing the background refresh below.
 * Concurrent callers share one in-flight fetch rather than issuing one each.
 */
export async function refreshModelRateCache(): Promise<void> {
  if (!inFlightRefresh) {
    inFlightRefresh = loadFromDb()
      .then((loaded) => {
        cache = loaded;
        cacheLoadedAt = Date.now();
      })
      .catch((err) => {
        // A failed refresh leaves the previous cache (or the seed fallback,
        // if there's never been one) in place — a DB blip must not turn into
        // mispriced usage. Loud because a persistent failure here means
        // `ModelRate` is silently not being read at all.
        console.error("[ai] failed to refresh ModelRate cache — keeping the previous rates", err);
      })
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

/**
 * Awaits a first load when the cache has never been populated in this
 * process, and returns immediately otherwise.
 *
 * This exists because "cold instance prices at the seed" is a much bigger
 * hole here than it looks. On a low-traffic serverless deployment (this app
 * is on Vercel Hobby, which scales to zero aggressively) a *cold* instance is
 * the common case, not the rare one — so leaving the first calls of every
 * instance on `MODEL_PRICES` would mean a calibration that found a model
 * costs 30% more than modelled would seldom actually be applied. A
 * self-correcting rate that mostly doesn't fire isn't self-correcting, and it
 * fails in the expensive direction: we'd charge the stale, lower seed rate
 * and eat the difference.
 *
 * Awaiting is affordable precisely here and nowhere else: `recordUsage` runs
 * *after* the model call has already returned, off the user-visible path, and
 * this is one indexed read of a table with one row per model. A cold start
 * already costs far more than that. Only the genuinely-cold case blocks — a
 * merely *stale* cache still answers from what it has and refreshes in the
 * background, since being five minutes behind is the bounded staleness the
 * TTL is for.
 */
export async function ensureModelRateCacheWarm(): Promise<void> {
  if (cache === null) await refreshModelRateCache();
}

/**
 * Synchronous lookup for `model-pricing.ts`. Returns `undefined` when the
 * model has no observed rate yet (never calibrated, or cache still cold) —
 * the caller falls back to `MODEL_PRICES` then `FALLBACK_PRICE`, same as
 * before this table existed.
 */
export function getCachedRate(model: string): CachedRate | undefined {
  if (cache === null || Date.now() - cacheLoadedAt > CACHE_TTL_MS) {
    // Fire-and-forget: this call still answers from whatever's cached (even
    // nothing) rather than waiting on the DB — see the file doc comment.
    void refreshModelRateCache();
  }
  return cache?.get(model);
}
