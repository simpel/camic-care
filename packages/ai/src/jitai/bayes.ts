/**
 * Fitting the reward model: conjugate Bayesian linear regression.
 *
 * The policy needs two things — a posterior mean, to know which arm it prefers,
 * and a posterior spread, to know how much to explore. A point estimate would
 * give it the first and not the second, and a bandit without the second is an
 * argmax policy that stops observing the arms it is confident about.
 *
 * ## Why a closed form and not gradient descent
 *
 * With a Gaussian likelihood and a Gaussian prior the posterior is Gaussian and
 * available in closed form. There is no learning rate, no epoch count, no
 * convergence to monitor, and no run that silently produces different weights
 * than yesterday's on the same data. At d = 35 features the whole fit is one
 * small matrix factorisation, so the frugal option and the exact option are the
 * same option.
 *
 * ## Why a ridge prior rather than a flat one
 *
 * A flat prior on a feature that never varied in the data — `isGeneric` before
 * the generic arm has ever been drawn, say — leaves its coefficient
 * unidentified, and the matrix that has to be inverted singular. The prior
 * fixes both: an unobserved feature's posterior collapses to the prior (mean
 * zero, full spread), which is the honest answer for something never measured,
 * and it means the precision matrix is positive definite by construction rather
 * than by luck.
 *
 * ## No feature scaling step
 *
 * A ridge penalty is not scale-invariant, so a regression like this usually
 * needs one. It does not here, because `features.ts` already clamps every
 * feature into `[0, 1]` or `[-1, 1]` — the scaling happened at the feature map,
 * where it can be read and reasoned about, instead of here where it would be a
 * fitted artefact nobody could interpret.
 *
 * Pure, dependency-free, and deliberately without `server-only`: it is
 * arithmetic, and the simulator in `evals/` runs it outside a request.
 */

/** Ratio of noise variance to prior variance — the ridge penalty λ.
 *
 * Chosen rather than fitted, and small: rewards live in roughly `[-0.4, 1]`
 * and a coefficient of order 1 is already a large effect on that scale, so a
 * unit-variance prior is weak without being flat. Raising it shrinks every
 * coefficient toward zero, which is toward "offer at the base rate" — the safe
 * direction, and worth remembering if a fitted policy ever needs blunting
 * without being switched off. */
export const RIDGE_LAMBDA = 1;

/** A floor on the estimated noise standard deviation.
 *
 * Load-bearing rather than defensive. σ̂ scales the entire posterior
 * covariance, so a fit that happens to explain its training rows almost
 * perfectly — which a few dozen rows of a near-deterministic early policy
 * easily can — would report near-zero uncertainty on every coefficient and the
 * sampler would stop exploring. The floor says: no matter how tidy the
 * residuals look, we are not that sure. */
export const MIN_NOISE_STDDEV = 0.05;

export type FitInput = {
  /** One row per observation: the feature vector of the action actually taken. */
  design: number[][];
  /** The observed reward for each row, same order. */
  targets: number[];
  /** Overrides the ridge penalty. Present for the simulator, which fits under
   * conditions this default was not chosen for. */
  lambda?: number;
};

export type Fit = {
  /** Posterior mean, one weight per feature. */
  mean: number[];
  /** Per-feature posterior standard deviation — the square root of the
   * diagonal of the covariance. Diagonal only, matching what `thompson.ts`
   * samples with and what a policy row stores. */
  stddev: number[];
  /** Estimated residual noise standard deviation, after the floor. Reported
   * because it is the one number that explains a suspiciously confident or
   * suspiciously timid policy. */
  noiseStddev: number;
  /** Rows the fit used. */
  rows: number;
  /** Root-mean-square residual on the training rows. Not a quality metric —
   * it is in-sample — but a useful sanity check beside `noiseStddev`. */
  rmse: number;
};

/**
 * Cholesky factorisation of a symmetric positive-definite matrix: `A = L Lᵀ`,
 * lower triangular.
 *
 * Throws rather than returning a flag. With a positive ridge penalty the input
 * is positive definite as a matter of algebra, so a failure here means the
 * design matrix contains something that is not a finite number — and a policy
 * fitted through that would be silently meaningless.
 */
export function cholesky(matrix: number[][]): number[][] {
  const n = matrix.length;
  const lower: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let sum = matrix[i]![j]!;
      for (let k = 0; k < j; k += 1) sum -= lower[i]![k]! * lower[j]![k]!;

      if (i === j) {
        if (!Number.isFinite(sum) || sum <= 0) {
          throw new Error(
            `cholesky: matrix is not positive definite at pivot ${i} (${sum})`,
          );
        }
        lower[i]![j] = Math.sqrt(sum);
      } else {
        lower[i]![j] = sum / lower[j]![j]!;
      }
    }
  }
  return lower;
}

/** Solves `L Lᵀ x = b` by forward then back substitution. */
function choleskySolve(lower: number[][], b: number[]): number[] {
  const n = lower.length;
  const y = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    let sum = b[i]!;
    for (let k = 0; k < i; k += 1) sum -= lower[i]![k]! * y[k]!;
    y[i] = sum / lower[i]![i]!;
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    let sum = y[i]!;
    for (let k = i + 1; k < n; k += 1) sum -= lower[k]![i]! * x[k]!;
    x[i] = sum / lower[i]![i]!;
  }
  return x;
}

/**
 * Fits the posterior over reward weights.
 *
 * Two passes, and the second one matters: the coefficients come from the ridge
 * solution, then the noise scale is estimated from that solution's residuals,
 * and only then is the covariance formed as `σ̂² (ΦᵀΦ + λI)⁻¹`. Fixing σ in
 * advance would make the policy's willingness to explore a constant somebody
 * guessed rather than a property of how predictable the reward turned out to
 * be.
 *
 * Throws on an empty design or a row/target length mismatch — both mean the
 * caller assembled the training set wrongly, and a policy fitted on a
 * misaligned design would be confidently wrong in a way no downstream check
 * could detect.
 */
export function fitRewardModel(input: FitInput): Fit {
  const { design, targets } = input;
  const rows = design.length;
  if (rows === 0) throw new Error("fitRewardModel: no rows");
  if (targets.length !== rows) {
    throw new Error(
      `fitRewardModel: ${rows} design rows against ${targets.length} targets`,
    );
  }
  const d = design[0]!.length;
  if (d === 0) throw new Error("fitRewardModel: rows have no features");

  const lambda = input.lambda ?? RIDGE_LAMBDA;

  // ΦᵀΦ + λI, and Φᵀr. Accumulated row by row rather than by materialising Φᵀ:
  // the design is tall and thin, so this touches each number once.
  const gram: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  const moment = new Array<number>(d).fill(0);

  design.forEach((row, index) => {
    if (row.length !== d) {
      throw new Error(
        `fitRewardModel: row ${index} has ${row.length} features, expected ${d}`,
      );
    }
    const target = targets[index]!;
    for (let i = 0; i < d; i += 1) {
      const xi = row[i]!;
      if (!Number.isFinite(xi)) {
        throw new Error(`fitRewardModel: row ${index} feature ${i} is not finite`);
      }
      moment[i] = moment[i]! + xi * target;
      for (let j = 0; j <= i; j += 1) {
        gram[i]![j] = gram[i]![j]! + xi * row[j]!;
      }
    }
  });

  // Mirror the lower triangle and add the prior precision.
  for (let i = 0; i < d; i += 1) {
    gram[i]![i] = gram[i]![i]! + lambda;
    for (let j = 0; j < i; j += 1) gram[j]![i] = gram[i]![j]!;
  }

  const lower = cholesky(gram);
  const mean = choleskySolve(lower, moment);

  // Residuals of the ridge solution.
  let sumSquares = 0;
  design.forEach((row, index) => {
    let predicted = 0;
    for (let i = 0; i < d; i += 1) predicted += mean[i]! * row[i]!;
    const residual = targets[index]! - predicted;
    sumSquares += residual * residual;
  });
  const rmse = Math.sqrt(sumSquares / rows);

  // Effective degrees of freedom are not `rows - d` under a ridge penalty, and
  // computing them properly needs the hat matrix's trace. `max(rows - d, 1)` is
  // the conservative approximation: it never divides by a number larger than
  // the honest one, so it never *understates* the noise, and understating the
  // noise is the direction that stops exploration.
  const dof = Math.max(rows - d, 1);
  const noiseStddev = Math.max(Math.sqrt(sumSquares / dof), MIN_NOISE_STDDEV);

  // diag(σ̂² (ΦᵀΦ + λI)⁻¹), one triangular solve per feature. d solves of a
  // d×d system is d³/3 work — microseconds at this size, and it avoids ever
  // forming the full inverse.
  const variance = new Array<number>(d).fill(0);
  const basis = new Array<number>(d).fill(0);
  for (let i = 0; i < d; i += 1) {
    basis.fill(0);
    basis[i] = 1;
    const column = choleskySolve(lower, basis);
    variance[i] = noiseStddev * noiseStddev * column[i]!;
  }

  return {
    mean,
    stddev: variance.map((v) => Math.sqrt(Math.max(v, 0))),
    noiseStddev,
    rows,
    rmse,
  };
}
