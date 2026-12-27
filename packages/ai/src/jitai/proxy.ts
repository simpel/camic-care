/**
 * Checking the proximity proxy against the thing it stands in for.
 *
 * ## Why this exists as code rather than as a task somebody remembers
 *
 * The reward has five terms that are measurements and one that is a *proxy*.
 * `proximityDrop` — how far the following turns moved away from the distress
 * side of the cue index — is the only term available on every decision, which
 * is what makes offering and staying quiet comparable at all. It is also the
 * only term that is not a reading of anything a person told us. It was included
 * with a stated kill condition: correlate it against measured `relief` on the
 * decisions carrying both, and **if the correlation is null, remove the term
 * rather than reweighting it**.
 *
 * A kill condition that lives only in a comment is a kill condition nobody
 * executes. So the nightly training run computes this and records the verdict
 * on the run, and `/admin/decisions` shows it. The check cannot be forgotten
 * because nothing has to remember it.
 *
 * ## Why removal rather than reweighting, if it fails
 *
 * Because the two responses answer different questions. Reweighting assumes the
 * term measures the right thing on the wrong scale; removal is the answer when
 * it does not measure the right thing at all. A proxy uncorrelated with its
 * target is not a weak signal to be shrunk — it is a different quantity, and a
 * small coefficient on a different quantity is still an instruction to optimise
 * something adjacent to what was meant. That is precisely how the subsystem
 * this replaced ended up tuning engagement.
 *
 * ## What this deliberately does not do
 *
 * It does not act. A failing verdict is reported and a person removes the term,
 * because removing a reward term is a `REWARD_WEIGHTS` version bump and a
 * deploy — rows already scored under v1 must keep meaning what they meant to
 * the policy trained on them. An automatic response would either silently
 * change what a stored reward means or silently invalidate every model fitted
 * on it.
 *
 * Pure: a list of number pairs in, a verdict out. No database, no clock.
 */

/** One decision that carried both readings. */
export type ProxyPair = {
  /** Distress points removed across the session, `pre - post`, signed. */
  reliefPoints: number;
  /** The proximity difference, `before - after`, signed. */
  proximityDrop: number;
};

/**
 * The verdict, and what each one licenses doing.
 *
 * Three values rather than two, because "we do not know yet" is the state this
 * will be in for months and is not the same as "it does not work". Collapsing
 * them would turn a cold start into a reason to delete a term.
 */
export type ProxyVerdict = "insufficient" | "keep" | "kill";

export type ProxyValidation = {
  n: number;
  /** Pearson correlation, or null when it cannot be computed — fewer than
   * three pairs, or no variation in one of the two series. */
  pearson: number | null;
  /** Approximate standard error of the correlation, `sqrt((1 - r²) / (n - 2))`.
   * Adequate here: the decision is a sign test against zero, not an interval
   * anyone will quote. */
  stdErr: number | null;
  /** The interval the verdict is read off. */
  ci95: { low: number; high: number } | null;
  verdict: ProxyVerdict;
  /** Prose, for a person reading this back months later. Never branched on —
   * `verdict` is the only field a program should test. Same convention as the
   * promotion rule's `reason`. */
  reason: string;
};

/**
 * How many paired decisions before the check says anything.
 *
 * Relief needs a session that was opened, completed, and rated at both ends,
 * and the proximity difference needs measurable turns on both sides of the
 * window. The intersection is a small fraction of decisions, so this floor will
 * take a while to clear — and clearing it early would be worse than waiting: a
 * correlation on thirty pairs has a standard error around 0.19, wide enough to
 * contain both "strong" and "nothing" at once.
 */
export const MIN_PROXY_PAIRS = 120;

/**
 * The correlation below which the term is not doing its job even if the
 * interval excludes zero.
 *
 * A separate bar from statistical significance on purpose. With enough rows an
 * r of 0.04 becomes significant, and a term explaining a sixth of a percent of
 * the variance in what it stands in for is not a proxy — it is a coincidence
 * with a small p-value. The kill condition is about whether the term measures
 * the right thing, so it needs a size, not just a sign.
 *
 * 0.15 is a low bar deliberately: the proxy carries a tenth of the reward's
 * weight, so it does not have to be a good measurement to be worth its place —
 * only a real one.
 */
export const MIN_PROXY_CORRELATION = 0.15;

function round(value: number, places = 3): string {
  return value.toFixed(places);
}

/**
 * Correlates the proxy against measured relief, and says what to do about it.
 *
 * A plain Pearson correlation on the raw, unweighted readings. Not Spearman,
 * and not clustered by person — both were considered and neither changes the
 * decision this feeds. The question is whether the term tracks its target at
 * all, and a rank correlation would answer a slightly different one while
 * making the reported number harder to compare against the weight it carries.
 * Clustering would widen the interval, which matters for a claim about
 * magnitude and not for a sign test with a floor on the effect size.
 */
export function correlateProxy(pairs: readonly ProxyPair[]): ProxyValidation {
  const n = pairs.length;

  if (n < 3) {
    return {
      n,
      pearson: null,
      stdErr: null,
      ci95: null,
      verdict: "insufficient",
      reason:
        `Only ${n} decisions carried both a relief reading and a proximity ` +
        `difference. Nothing can be said about a correlation from that.`,
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (const pair of pairs) {
    sumX += pair.proximityDrop;
    sumY += pair.reliefPoints;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const pair of pairs) {
    const dx = pair.proximityDrop - meanX;
    const dy = pair.reliefPoints - meanY;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }

  // A relative tolerance rather than `<= 0`, because summing four hundred
  // identical values and subtracting their mean does not cancel exactly:
  // `0.3 × 400` is not `120`, so a genuinely constant series leaves a variance
  // around 1e-30 and the correlation computed from it is the ratio of two
  // rounding errors. That produced a confident "kill" from a degenerate sample
  // the first time this was tested, which is the exact failure this branch
  // exists to prevent.
  const negligible = (variance: number, mean: number) =>
    variance <= Math.max(Math.abs(mean), 1) ** 2 * n * 1e-12;

  if (negligible(sxx, meanX) || negligible(syy, meanY)) {
    // One of the two series never varied. Not a null correlation — an
    // undefined one, and reading it as null would delete a term on the
    // strength of a degenerate sample.
    return {
      n,
      pearson: null,
      stdErr: null,
      ci95: null,
      verdict: "insufficient",
      reason:
        `One of the two series is constant across all ${n} decisions ` +
        `(${negligible(sxx, meanX) ? "the proximity difference" : "measured relief"} never ` +
        `varied), so the correlation is undefined rather than absent.`,
    };
  }

  const pearson = sxy / Math.sqrt(sxx * syy);
  const stdErr = Math.sqrt(Math.max(1 - pearson * pearson, 0) / Math.max(n - 2, 1));
  const ci95 = { low: pearson - 1.96 * stdErr, high: pearson + 1.96 * stdErr };

  if (n < MIN_PROXY_PAIRS) {
    return {
      n,
      pearson,
      stdErr,
      ci95,
      verdict: "insufficient",
      reason:
        `${n} paired decisions against a floor of ${MIN_PROXY_PAIRS}. The correlation ` +
        `so far is ${round(pearson)} (95% CI ${round(ci95.low)} to ${round(ci95.high)}), ` +
        `which is reported for interest and is not yet evidence either way.`,
    };
  }

  // Two ways to fail, and both are the kill condition. Either the interval
  // contains zero — the term may not track relief at all — or it excludes zero
  // but the effect is too small for the term to be measuring the right thing.
  if (ci95.low <= 0) {
    return {
      n,
      pearson,
      stdErr,
      ci95,
      verdict: "kill",
      reason:
        `The proximity proxy does not track measured relief: r = ${round(pearson)} over ` +
        `${n} paired decisions, 95% CI ${round(ci95.low)} to ${round(ci95.high)}, which ` +
        `contains zero. The stated response is to remove the term from the reward rather ` +
        `than reweight it — a proxy uncorrelated with its target is a different quantity, ` +
        `and a small coefficient on a different quantity is still an instruction to ` +
        `optimise something adjacent to what was meant. Removing it is a new entry in ` +
        `REWARD_WEIGHTS and a deploy, never an edit to the version already in service.`,
    };
  }

  if (pearson < MIN_PROXY_CORRELATION) {
    return {
      n,
      pearson,
      stdErr,
      ci95,
      verdict: "kill",
      reason:
        `The proximity proxy tracks measured relief detectably but negligibly: ` +
        `r = ${round(pearson)} over ${n} paired decisions, clear of zero but under the ` +
        `${MIN_PROXY_CORRELATION} floor. With enough rows a correlation of almost any size ` +
        `becomes significant, and a term explaining this little of the variance in what it ` +
        `stands in for is a coincidence with a small p-value. Same response as a null ` +
        `result: remove the term.`,
    };
  }

  return {
    n,
    pearson,
    stdErr,
    ci95,
    verdict: "keep",
    reason:
      `The proximity proxy tracks measured relief: r = ${round(pearson)} over ${n} paired ` +
      `decisions, 95% CI ${round(ci95.low)} to ${round(ci95.high)}. It earns its place in ` +
      `the reward as the one term available on every decision.`,
  };
}

/** Reads a stored `rewardComponents` blob into a pair, or null when it does not
 * carry both readings.
 *
 * Checked rather than cast: this reads JSON written by some build of
 * `computeReward`, and a row from before `measurements` existed simply has no
 * such key. Returning null for those is the honest behaviour — they are
 * decisions the validation cannot see, and the `n` it reports says so. */
export function readProxyPair(components: unknown): ProxyPair | null {
  if (typeof components !== "object" || components === null) return null;
  const measurements = (components as { measurements?: unknown }).measurements;
  if (typeof measurements !== "object" || measurements === null) return null;
  const { reliefPoints, proximityDrop } = measurements as {
    reliefPoints?: unknown;
    proximityDrop?: unknown;
  };
  if (typeof reliefPoints !== "number" || !Number.isFinite(reliefPoints)) return null;
  if (typeof proximityDrop !== "number" || !Number.isFinite(proximityDrop)) return null;
  return { reliefPoints, proximityDrop };
}
