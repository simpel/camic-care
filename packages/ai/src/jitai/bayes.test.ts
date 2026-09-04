import { describe, expect, it } from "vitest";
import { cholesky, fitRewardModel, MIN_NOISE_STDDEV } from "./bayes";

/** Deterministic uniform-ish stream, so a "noisy data" test is still a test. */
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Two uniforms in, one standard normal out. */
function normals(seed: number): () => number {
  const rng = lcg(seed);
  return () => {
    const u = Math.max(rng(), Number.EPSILON);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  };
}

describe("cholesky", () => {
  it("factorises a known matrix", () => {
    // [[4,2],[2,3]] = L Lᵀ with L = [[2,0],[1,sqrt(2)]].
    const lower = cholesky([
      [4, 2],
      [2, 3],
    ]);
    expect(lower[0]![0]).toBeCloseTo(2, 10);
    expect(lower[0]![1]).toBe(0);
    expect(lower[1]![0]).toBeCloseTo(1, 10);
    expect(lower[1]![1]).toBeCloseTo(Math.SQRT2, 10);
  });

  it("refuses a matrix that is not positive definite", () => {
    // Rather than returning a flag: with a positive ridge penalty this cannot
    // happen algebraically, so reaching it means the design contained something
    // that is not a finite number, and a policy fitted through that would be
    // silently meaningless.
    expect(() =>
      cholesky([
        [1, 2],
        [2, 1],
      ]),
    ).toThrow(/positive definite/);
  });
});

describe("fitRewardModel", () => {
  it("recovers known coefficients from clean data", () => {
    // The test the whole file exists to pass. Three features including a bias,
    // a known weight vector, and no noise: the ridge penalty biases the
    // estimate slightly toward zero, so this asserts closeness rather than
    // equality — and the tolerance is what a λ of 1 against 200 rows buys.
    const truth = [0.2, 0.8, -0.5];
    const rng = lcg(7);
    const design: number[][] = [];
    const targets: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      const row = [1, rng(), rng()];
      design.push(row);
      targets.push(truth[0]! * row[0]! + truth[1]! * row[1]! + truth[2]! * row[2]!);
    }

    const fit = fitRewardModel({ design, targets });
    expect(fit.mean[0]).toBeCloseTo(truth[0]!, 1);
    expect(fit.mean[1]).toBeCloseTo(truth[1]!, 1);
    expect(fit.mean[2]).toBeCloseTo(truth[2]!, 1);
    expect(fit.rows).toBe(200);
    expect(fit.rmse).toBeLessThan(0.05);
  });

  it("recovers the sign and ordering under noise", () => {
    // Rewards are noisy in the way that matters here: two features with the
    // same sign but different magnitudes have to stay ordered, because the
    // policy's preference between arms is exactly that ordering.
    const noise = normals(11);
    const rng = lcg(13);
    const design: number[][] = [];
    const targets: number[] = [];
    for (let i = 0; i < 600; i += 1) {
      const row = [1, rng(), rng(), rng()];
      design.push(row);
      targets.push(0.1 + 0.6 * row[1]! + 0.2 * row[2]! - 0.4 * row[3]! + 0.15 * noise());
    }

    const fit = fitRewardModel({ design, targets });
    expect(fit.mean[1]!).toBeGreaterThan(fit.mean[2]!);
    expect(fit.mean[2]!).toBeGreaterThan(0);
    expect(fit.mean[3]!).toBeLessThan(0);
  });

  it("collapses an unobserved feature to the prior", () => {
    // `isGeneric` before the generic arm has ever been drawn. A flat prior
    // leaves this coefficient unidentified and the matrix singular; the ridge
    // prior answers "we have no idea" with mean zero and the widest spread of
    // any coefficient, which is the honest reading of a column of zeros.
    const rng = lcg(3);
    const design: number[][] = [];
    const targets: number[] = [];
    for (let i = 0; i < 100; i += 1) {
      const varying = rng();
      design.push([1, varying, 0]);
      targets.push(0.3 + 0.5 * varying);
    }

    const fit = fitRewardModel({ design, targets });
    expect(fit.mean[2]).toBe(0);
    expect(fit.stddev[2]!).toBeGreaterThan(fit.stddev[1]!);
  });

  it("reports more uncertainty on fewer rows", () => {
    // What makes the sampler explore early and settle later. If this ever
    // inverts, exploration is being driven by something other than evidence.
    const rng = lcg(5);
    const rowsFor = (n: number) => {
      const design: number[][] = [];
      const targets: number[] = [];
      for (let i = 0; i < n; i += 1) {
        const x = rng();
        design.push([1, x]);
        targets.push(0.4 * x);
      }
      return fitRewardModel({ design, targets });
    };

    const few = rowsFor(20);
    const many = rowsFor(2000);
    expect(many.stddev[1]!).toBeLessThan(few.stddev[1]!);
  });

  it("never reports less noise than the floor", () => {
    // A near-deterministic early policy can produce residuals this tidy on a
    // few dozen rows. Without the floor the posterior would collapse and the
    // sampler would stop exploring on the strength of an accident.
    const rng = lcg(17);
    const design: number[][] = [];
    const targets: number[] = [];
    for (let i = 0; i < 500; i += 1) {
      const x = rng();
      design.push([1, x]);
      targets.push(0.2 + 0.6 * x);
    }

    const fit = fitRewardModel({ design, targets });
    expect(fit.rmse).toBeLessThan(MIN_NOISE_STDDEV);
    expect(fit.noiseStddev).toBe(MIN_NOISE_STDDEV);
  });

  it("refuses a misaligned training set", () => {
    expect(() => fitRewardModel({ design: [], targets: [] })).toThrow(/no rows/);
    expect(() => fitRewardModel({ design: [[1, 2]], targets: [] })).toThrow(/against/);
    expect(() =>
      fitRewardModel({ design: [[1, 2], [1]], targets: [0, 0] }),
    ).toThrow(/row 1 has 1 features/);
    expect(() =>
      fitRewardModel({ design: [[1, Number.NaN]], targets: [0] }),
    ).toThrow(/not finite/);
  });
});
