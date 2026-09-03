import { describe, expect, it } from "vitest";
import {
  MIN_PROXY_CORRELATION,
  MIN_PROXY_PAIRS,
  correlateProxy,
  readProxyPair,
  type ProxyPair,
} from "./proxy";

/** A deterministic stream, so a verdict is reproducible. Same LCG the other
 * pure tests here use. */
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** `n` pairs where the proxy carries `strength` of the signal in relief, plus
 * noise. `strength: 0` is the null case the kill condition exists for. */
function pairs(n: number, strength: number, seed = 1): ProxyPair[] {
  const rng = lcg(seed);
  return Array.from({ length: n }, () => {
    const shared = rng() * 2 - 1;
    return {
      reliefPoints: shared * 5 + (rng() * 2 - 1) * 2,
      proximityDrop: shared * strength + (rng() * 2 - 1) * (1 - strength),
    };
  });
}

describe("correlateProxy", () => {
  it("says nothing on too few pairs", () => {
    // The state this will be in for months. Reporting "kill" from a cold start
    // would delete a reward term on the strength of no evidence.
    const result = correlateProxy(pairs(MIN_PROXY_PAIRS - 1, 0.9));
    expect(result.verdict).toBe("insufficient");
    // The correlation is still reported — it is interesting, just not evidence.
    expect(result.pearson).toBeGreaterThan(0.5);
    expect(result.reason).toContain(String(MIN_PROXY_PAIRS));
  });

  it("keeps a proxy that tracks relief", () => {
    const result = correlateProxy(pairs(400, 0.8));
    expect(result.verdict).toBe("keep");
    expect(result.pearson!).toBeGreaterThan(MIN_PROXY_CORRELATION);
    expect(result.ci95!.low).toBeGreaterThan(0);
  });

  it("kills a proxy uncorrelated with relief", () => {
    const result = correlateProxy(pairs(400, 0));
    expect(result.verdict).toBe("kill");
    expect(result.ci95!.low).toBeLessThanOrEqual(0);
    // The reason has to say what to do, because the response is not the
    // obvious one: remove rather than reweight.
    expect(result.reason).toContain("remove the term");
  });

  it("kills a proxy that is significant but negligible", () => {
    // The case a p-value alone would pass. With enough rows a correlation of
    // almost any size clears zero, and a term explaining a fraction of a
    // percent of the variance in what it stands in for is a coincidence with a
    // small p-value rather than a proxy.
    const result = correlateProxy(pairs(20_000, 0.1));
    expect(result.pearson!).toBeGreaterThan(0);
    expect(result.pearson!).toBeLessThan(MIN_PROXY_CORRELATION);
    expect(result.ci95!.low).toBeGreaterThan(0);
    expect(result.verdict).toBe("kill");
    expect(result.reason).toContain("negligibly");
  });

  it("refuses to read a constant series as a null correlation", () => {
    // An undefined correlation, not an absent one. Treating the two the same
    // would delete a term on a degenerate sample — every proximity difference
    // identical is a bug upstream, not a finding about the reward.
    const flat = Array.from({ length: 400 }, (_, index) => ({
      reliefPoints: index % 7,
      proximityDrop: 0.3,
    }));
    const result = correlateProxy(flat);
    expect(result.verdict).toBe("insufficient");
    expect(result.pearson).toBeNull();
    expect(result.reason).toContain("undefined rather than absent");
  });

  it("keeps a strongly negative correlation out of `keep`", () => {
    // A proxy that moves the *wrong* way is not a proxy that works. The floor
    // is on the signed correlation for exactly this reason: reading |r| would
    // let a term that says "things got worse" earn its place by being
    // reliably backwards.
    const inverted = pairs(400, 0.8).map((pair) => ({
      ...pair,
      proximityDrop: -pair.proximityDrop,
    }));
    const result = correlateProxy(inverted);
    expect(result.pearson!).toBeLessThan(0);
    expect(result.verdict).toBe("kill");
  });

  it("handles an empty set", () => {
    const result = correlateProxy([]);
    expect(result.verdict).toBe("insufficient");
    expect(result.n).toBe(0);
  });
});

describe("readProxyPair", () => {
  it("reads a stored breakdown", () => {
    expect(
      readProxyPair({ measurements: { reliefPoints: 3, proximityDrop: 0.2 } }),
    ).toEqual({ reliefPoints: 3, proximityDrop: 0.2 });
  });

  it("returns null when either reading is absent", () => {
    // The common case: relief needs a session rated at both ends, the
    // proximity difference needs measurable turns on both sides of the window,
    // and most decisions have one or neither.
    expect(readProxyPair({ measurements: { reliefPoints: null, proximityDrop: 0.2 } })).toBeNull();
    expect(readProxyPair({ measurements: { reliefPoints: 3, proximityDrop: null } })).toBeNull();
  });

  it("returns null for a row written before measurements existed", () => {
    expect(readProxyPair({ terms: { relief: 0.09 }, unmeasured: [] })).toBeNull();
    expect(readProxyPair(null)).toBeNull();
    expect(readProxyPair("not an object")).toBeNull();
  });

  it("refuses a non-numeric reading rather than coercing it", () => {
    expect(
      readProxyPair({ measurements: { reliefPoints: "3", proximityDrop: 0.2 } }),
    ).toBeNull();
    expect(
      readProxyPair({ measurements: { reliefPoints: 3, proximityDrop: Number.NaN } }),
    ).toBeNull();
  });
});
