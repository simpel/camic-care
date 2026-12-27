import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@repo/db", () => ({ prisma: { modelRate: { findMany } } }));

const { ensureModelRateCacheWarm, getCachedRate, refreshModelRateCache } = await import(
  "./model-rate-cache"
);

const RATE = { model: "openai/gpt-5-mini", input: 0.5, cachedInput: 0.05, output: 4 };

beforeEach(() => {
  vi.clearAllMocks();
  findMany.mockResolvedValue([RATE]);
});

/**
 * `getCachedRate` is deliberately non-blocking: it answers from whatever is
 * cached and refreshes in the background. That's right for a *stale* cache,
 * but on a genuinely cold one it means the call prices at the `MODEL_PRICES`
 * seed instead of the calibrated `ModelRate`.
 *
 * On a scale-to-zero deployment (Vercel Hobby) a cold instance is the common
 * case, not the rare one, so without an explicit warm-up a calibration that
 * found a model costs more than modelled would seldom reach a real charge —
 * and it fails in the expensive direction, charging the lower seed rate and
 * eating the difference. `recordUsage` awaits `ensureModelRateCacheWarm`
 * before pricing for exactly this reason.
 */
describe("ensureModelRateCacheWarm", () => {
  it("loads the calibrated rate before the first pricing read, not after it", async () => {
    // Cold: nothing cached yet, so a bare synchronous read sees nothing and
    // the caller would fall back to the seed.
    expect(getCachedRate(RATE.model)).toBeUndefined();

    await ensureModelRateCacheWarm();

    expect(getCachedRate(RATE.model)).toEqual({
      input: RATE.input,
      cachedInput: RATE.cachedInput,
      output: RATE.output,
    });

    // And it only pays for that once per process: every later call is a
    // no-op, so this is a cold-start cost, not a per-call one. Asserted here
    // rather than in its own test because the cache is module-level — a
    // separate test would inherit the warm cache from this one and assert
    // nothing.
    await ensureModelRateCacheWarm();
    await ensureModelRateCacheWarm();
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  /**
   * A DB blip must not turn into mispriced usage: a failed load leaves the
   * cache as it was and the caller falls back to the seed, rather than
   * throwing inside `recordUsage` — which is wrapped in log-and-swallow, so a
   * throw here would silently cost the usage row *and* the debit.
   */
  it("never throws when the rate table can't be read", async () => {
    findMany.mockRejectedValue(new Error("database down"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(refreshModelRateCache()).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("failed to refresh ModelRate cache"),
      expect.anything(),
    );
    error.mockRestore();
  });
});
