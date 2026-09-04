/**
 * Seeded randomness for the simulator.
 *
 * Everything stochastic in `evals/src/policy/` draws from one of these, and
 * nothing reaches `Math.random`. Two reasons, and the second is the one that
 * makes the comparison in `compare.ts` worth anything:
 *
 * - **A run has to be reproducible.** A simulator that reports a different
 *   winner on a re-run is not evidence about a policy, it is a coin flip with
 *   extra steps, and it could never gate CI.
 * - **Policies have to face the same world.** Two policies compared on
 *   independently generated cohorts differ by however much the cohorts differ,
 *   and that noise is far larger than the effect being measured at these
 *   sample sizes. So every exogenous draw — who these people are, what a turn
 *   looks like, how a person responds to a given action — is keyed by
 *   *position* rather than taken from a running stream: `streamFor(seed,
 *   ...path)` gives the same numbers to every policy at the same
 *   (person, day, turn). This is common random numbers, and it is the standard
 *   variance-reduction move for exactly this design.
 *
 * The consequence worth stating: a policy's history still diverges, because
 * distress carries over and dosage accumulates. Only the *shocks* are shared.
 * That is the honest version — an intervention that helps genuinely leaves the
 * person somewhere else on the next turn, and a simulator that pinned the
 * whole trajectory would have nothing to measure.
 */

/** Same shape as the sampler's `Rng`, so one can be passed straight to
 * `sampleAction` without an adapter. */
export type Rng = () => number;

/**
 * mulberry32. Small, fast, and good enough that consecutive draws are not
 * visibly correlated — which the LCG in `train.ts` is not, and does not need to
 * be, since it feeds one estimator rather than a whole generative world.
 */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a over the path, so a stream is addressed by where it is rather than by
 * when it was asked for. Mixed with the base seed so a whole run can be moved
 * by changing one number. */
export function streamSeed(seed: number, ...path: number[]): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (const part of path) {
    // Two rounds per component: one over the low bits, one over the high, so
    // that (0, 1) and (1, 0) are not near-neighbours in the output.
    hash = Math.imul(hash ^ (part & 0xffff), 16777619) >>> 0;
    hash = Math.imul(hash ^ (part >>> 16), 16777619) >>> 0;
  }
  return hash >>> 0;
}

/** A generator addressed by position. See the header. */
export function streamFor(seed: number, ...path: number[]): Rng {
  return seededRng(streamSeed(seed, ...path));
}

export function uniform(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function bernoulli(rng: Rng, probability: number): boolean {
  return rng() < probability;
}

/** Box–Muller, same as the sampler's. Duplicated rather than imported because
 * `thompson.ts` keeps its copy private, and a two-line function is a poor
 * reason to widen that module's surface. */
export function normal(rng: Rng): number {
  let u = rng();
  if (u <= 0) u = Number.EPSILON;
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Pearson correlation, with its clustered-free standard error. Used to report
 * how well the measured reward tracks the world's own welfare — the one number
 * that says whether the reward weights are pointed at the right thing. */
export function correlation(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += xs[i]!;
    sumY += ys[i]!;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i]! - meanX;
    const dy = ys[i]! - meanY;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  if (sxx <= 0 || syy <= 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}
