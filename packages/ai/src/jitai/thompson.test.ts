import { describe, expect, it } from "vitest";
import { clipDistribution, sampleAction, uninformativePrior, type Rng } from "./thompson";

/** A deterministic RNG cycling a fixed sequence — enough to make a draw
 * reproducible without pretending to be a real generator. */
function seededRng(values: number[]): Rng {
  let i = 0;
  return () => {
    const value = values[i % values.length]!;
    i += 1;
    return value;
  };
}

/** A cheap deterministic stream that still looks uniform-ish, for tests that
 * need many draws rather than a specific one. */
function lcg(seed: number): Rng {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("clipDistribution", () => {
  it("keeps every arm observable", () => {
    // The guarantee the whole design rests on: an arm with probability zero
    // never appears in the data again and its estimate can never be corrected.
    const clipped = clipDistribution([1, 0, 0, 0], 0.05, 0.95);
    for (const p of clipped) expect(p).toBeGreaterThanOrEqual(0.05 - 1e-9);
  });

  it("respects the ceiling as well as the floor", () => {
    const clipped = clipDistribution([1, 0, 0], 0.05, 0.8);
    for (const p of clipped) {
      expect(p).toBeGreaterThanOrEqual(0.05 - 1e-9);
      expect(p).toBeLessThanOrEqual(0.8 + 1e-9);
    }
  });

  it("still sums to one after clipping", () => {
    // Renormalising can push a value back outside the bounds, which is why the
    // implementation iterates. If it only clipped once, this and the bounds
    // check above could not both hold.
    const clipped = clipDistribution([0.98, 0.01, 0.005, 0.005], 0.05, 0.9);
    const total = clipped.reduce((sum, p) => sum + p, 0);
    expect(total).toBeCloseTo(1, 9);
  });

  it("falls back to uniform when the floor cannot be satisfied", () => {
    // Twenty-five arms at a floor of 0.05 need 1.25 of probability. Uniform is
    // the only distribution keeping every arm observable, and is also the most
    // exploratory — the right direction to fail in.
    const clipped = clipDistribution(new Array(25).fill(0.04), 0.05, 0.95);
    for (const p of clipped) expect(p).toBeCloseTo(1 / 25, 9);
  });

  it("leaves an already-valid distribution alone", () => {
    const clipped = clipDistribution([0.5, 0.3, 0.2], 0.05, 0.95);
    expect(clipped[0]).toBeCloseTo(0.5, 9);
    expect(clipped[1]).toBeCloseTo(0.3, 9);
    expect(clipped[2]).toBeCloseTo(0.2, 9);
  });

  it("handles an empty set without throwing", () => {
    expect(clipDistribution([], 0.05, 0.95)).toEqual([]);
  });
});

describe("sampleAction", () => {
  const prior = uninformativePrior(3);
  const arms = [
    { id: "none", features: [1, 0, 0] },
    { id: "generic", features: [1, 1, 0] },
    { id: "tech1", features: [1, 1, 1] },
  ];

  it("logs the probability of the arm it actually chose", () => {
    // Without this the propensity is a number about a different draw, and every
    // estimator that divides by it is quietly wrong.
    const result = sampleAction(
      arms,
      { ...prior, propensityFloor: 0.05, propensityCeiling: 0.95 },
      lcg(7),
    );
    const logged = result.distribution.find((entry) => entry.id === result.chosenId);
    expect(logged?.p).toBeCloseTo(result.propensity, 9);
  });

  it("returns a distribution over every arm that sums to one", () => {
    const result = sampleAction(
      arms,
      { ...prior, propensityFloor: 0.05, propensityCeiling: 0.95 },
      lcg(11),
    );
    expect(result.distribution).toHaveLength(3);
    const total = result.distribution.reduce((sum, entry) => sum + entry.p, 0);
    expect(total).toBeCloseTo(1, 9);
  });

  it("never assigns an arm zero probability", () => {
    // A confident model plus a hard argmax is how an arm disappears. The
    // weights here strongly favour one arm; the floor has to survive that.
    const confident = {
      mean: [0, 0, 10],
      stddev: [0.01, 0.01, 0.01],
      propensityFloor: 0.05,
      propensityCeiling: 0.95,
    };
    const result = sampleAction(arms, confident, lcg(3));
    for (const entry of result.distribution) {
      expect(entry.p).toBeGreaterThanOrEqual(0.05 - 1e-9);
    }
  });

  it("is reproducible under a seeded generator", () => {
    const config = { ...prior, propensityFloor: 0.05, propensityCeiling: 0.95 };
    const a = sampleAction(arms, config, lcg(42));
    const b = sampleAction(arms, config, lcg(42));
    expect(a.chosenId).toBe(b.chosenId);
    expect(a.propensity).toBeCloseTo(b.propensity, 12);
  });

  it("keeps the null arm in play under an uninformative prior", () => {
    // The cold start has to be able to say nothing. A prior that could only
    // ever offer would spend the first weeks proving that offering is fine.
    const config = { ...prior, propensityFloor: 0.05, propensityCeiling: 0.95 };
    const chosen = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      chosen.add(sampleAction(arms, config, lcg(seed)).chosenId);
    }
    expect(chosen.has("none")).toBe(true);
  });

  it("marks a draw against the mean model as exploration", () => {
    // `explored` is recorded rather than re-derived later, because the
    // parameters that made a draw exploratory will have moved on by then.
    const confident = {
      mean: [0, 0, 10],
      stddev: [0, 0, 0],
      propensityFloor: 0.3,
      propensityCeiling: 0.4,
      draws: 20,
    };
    // With a flat clip and no posterior spread, the draw is forced away from
    // the greedy arm often enough that at least one of these is exploration.
    const results = Array.from({ length: 10 }, (_, seed) =>
      sampleAction(arms, confident, lcg(seed + 1)),
    );
    expect(results.some((result) => result.explored)).toBe(true);
  });

  it("throws rather than silently doing nothing on an empty action set", () => {
    // The caller always has the null arm and the generic offer, so empty means
    // the action space was assembled wrongly — which would otherwise look
    // exactly like a system that had quietly stopped offering anything.
    expect(() =>
      sampleAction([], { ...prior, propensityFloor: 0.05, propensityCeiling: 0.95 }, lcg(1)),
    ).toThrow(/no arms/);
  });

  it("survives a generator that returns zero", () => {
    // Math.log(0) is -Infinity, which would poison every sampled weight.
    const result = sampleAction(
      arms,
      { ...prior, propensityFloor: 0.05, propensityCeiling: 0.95, draws: 5 },
      seededRng([0, 0, 0, 0]),
    );
    expect(Number.isFinite(result.propensity)).toBe(true);
    for (const entry of result.distribution) expect(Number.isFinite(entry.p)).toBe(true);
  });
});

describe("uninformativePrior", () => {
  it("scores every arm identically", () => {
    // Zero mean is what makes the cold start informative about every arm
    // rather than about whichever one a hand-set prior favoured — and, in
    // particular, not a reconstruction of the thresholds being replaced.
    const { mean, stddev } = uninformativePrior(5);
    expect(mean).toEqual([0, 0, 0, 0, 0]);
    expect(stddev).toEqual([1, 1, 1, 1, 1]);
  });
});
