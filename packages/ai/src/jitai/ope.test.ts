import { describe, expect, it } from "vitest";
import { clusteredStdErr, fitAndEvaluate, type OpeRow, type PolicyParams } from "./ope";
import type { Rng } from "./thompson";

function lcg(seed: number): Rng {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const CLIP = { propensityFloor: 0.05, propensityCeiling: 0.95 };

/**
 * A synthetic world with two arms and a known truth.
 *
 * Feature 0 is the bias; feature 1 is the offer indicator; feature 2 is a
 * context that interacts with offering. Reward is linear in those, plus noise.
 * The logged policy offers with a fixed probability regardless of context — so
 * a policy that learns to offer only when the context is favourable genuinely
 * is better, and the estimator has to see that from data the logged policy
 * generated.
 */
function world(options: {
  rows: number;
  loggedOfferProbability: number;
  offerWeight: number;
  contextInteraction: number;
  people?: number;
  seed?: number;
}): OpeRow[] {
  const rng = lcg(options.seed ?? 42);
  const people = options.people ?? 40;
  const rows: OpeRow[] = [];

  for (let i = 0; i < options.rows; i += 1) {
    const context = rng();
    const arms = [
      { id: "none", features: [1, 0, 0] },
      { id: "offer", features: [1, 1, context] },
    ];
    const offered = rng() < options.loggedOfferProbability;
    const chosenId = offered ? "offer" : "none";
    const propensity = offered
      ? options.loggedOfferProbability
      : 1 - options.loggedOfferProbability;

    const truth = offered
      ? 0.2 + options.offerWeight + options.contextInteraction * context
      : 0.2;
    // Bounded noise rather than Gaussian: the reward is a bounded composite in
    // reality, and a fat tail here would test the estimator's variance instead
    // of its correctness.
    const noise = (rng() - 0.5) * 0.2;

    rows.push({
      clusterId: `person-${i % people}`,
      arms,
      chosenId,
      propensity,
      reward: truth + noise,
    });
  }
  return rows;
}

/** A policy that never offers: all weight on the bias, none on the indicator,
 * and no spread, so its distribution is deterministic up to the clip. */
const NEVER_OFFER: PolicyParams = { mean: [1, -10, 0], stddev: [0, 0, 0] };
/** A policy that always offers. */
const ALWAYS_OFFER: PolicyParams = { mean: [0, 10, 0], stddev: [0, 0, 0] };

describe("clusteredStdErr", () => {
  it("treats one person's rows as one observation", () => {
    // Twenty identical values from one person carry no more information than
    // one value from that person. An unclustered standard error would shrink
    // with the row count and report false precision.
    const values = new Array<number>(20).fill(0.5);
    const oneCluster = clusteredStdErr(values, new Array<string>(20).fill("a"));
    expect(oneCluster).toBe(0);
  });

  it("grows when the same spread comes from fewer people", () => {
    // The same eight numbers, read two ways. Eight people who happen to
    // disagree is evidence about a population; two people who each said the
    // same thing four times is much less, and the error bar has to say so.
    const values = [0, 0, 0, 0, 1, 1, 1, 1];
    const manyPeople = clusteredStdErr(values, ["a", "b", "c", "d", "e", "f", "g", "h"]);
    const fewPeople = clusteredStdErr(values, ["a", "a", "a", "a", "b", "b", "b", "b"]);
    expect(fewPeople).toBeGreaterThan(manyPeople);
  });

  it("has no error bar to report from a single cluster", () => {
    // Zero rather than NaN: with one person there is no between-person
    // variation to estimate, and the promotion rule reads this number.
    expect(clusteredStdErr([1, 2, 3], ["a", "a", "a"])).toBe(0);
  });
});

describe("fitAndEvaluate", () => {
  it("prefers the policy the truth favours", () => {
    // Offering is worth +0.3 here regardless of context, so a fitted policy
    // should beat one that never offers — and the estimate of the difference
    // should be positive by a wide margin on a thousand rows.
    const rows = world({
      rows: 1000,
      loggedOfferProbability: 0.5,
      offerWeight: 0.3,
      contextInteraction: 0,
    });

    const result = fitAndEvaluate({
      rows,
      activeParams: NEVER_OFFER,
      config: CLIP,
      rng: lcg(1),
    });

    expect(result).not.toBeNull();
    expect(result!.ope.difference.estimate).toBeGreaterThan(0);
    expect(result!.ope.candidate.estimate).toBeGreaterThan(result!.ope.active.estimate);
    // The fitted weight on the offer indicator should have found the sign.
    expect(result!.fit.mean[1]!).toBeGreaterThan(0);
  });

  it("prefers staying quiet when offering costs something", () => {
    // The direction that matters more: a reward function saying offers hurt
    // has to produce a policy that offers less, or the whole apparatus is a
    // ratchet toward interrupting people.
    const rows = world({
      rows: 1000,
      loggedOfferProbability: 0.5,
      offerWeight: -0.3,
      contextInteraction: 0,
    });

    const result = fitAndEvaluate({
      rows,
      activeParams: ALWAYS_OFFER,
      config: CLIP,
      rng: lcg(2),
    });

    expect(result).not.toBeNull();
    expect(result!.ope.difference.estimate).toBeGreaterThan(0);
    expect(result!.fit.mean[1]!).toBeLessThan(0);
  });

  it("recovers a value close to the truth for a known policy", () => {
    // The estimator's actual job. Under a never-offer policy every reward is
    // 0.2 plus mean-zero noise, so its value is 0.2 — and the estimate has to
    // land there from data where half the rows were offers.
    const rows = world({
      rows: 1500,
      loggedOfferProbability: 0.5,
      offerWeight: 0.4,
      contextInteraction: 0,
    });

    const result = fitAndEvaluate({
      rows,
      activeParams: NEVER_OFFER,
      config: CLIP,
      rng: lcg(3),
    });

    expect(result).not.toBeNull();
    // Not exact: the never-offer policy still has a 0.05 propensity floor on
    // the offer arm, so its true value is slightly above 0.2, and the
    // estimate carries Monte-Carlo error on top.
    expect(result!.ope.active.estimate).toBeGreaterThan(0.17);
    expect(result!.ope.active.estimate).toBeLessThan(0.28);
  });

  it("manufactures no margin against a policy that is already the fitted one", () => {
    // The null case, and the one the promotion rule depends on. The active
    // policy here *is* the fit — so the candidate has nothing left to find,
    // and the signed margin the promotion rule reads must not clear a single
    // standard error.
    //
    // Not a symmetric assertion: the active policy is the full-data fit while
    // each candidate is a fold fit that never saw the rows it is scored on, so
    // the difference is expected to come out slightly *negative*. That is the
    // cross-fitting conservatism working, and it is the right direction for a
    // rule that decides what to serve people.
    const rows = world({
      rows: 800,
      loggedOfferProbability: 0.5,
      offerWeight: 0,
      contextInteraction: 0,
    });

    const fitted = fitAndEvaluate({
      rows,
      activeParams: NEVER_OFFER,
      config: CLIP,
      rng: lcg(4),
    })!;

    const againstItself = fitAndEvaluate({
      rows,
      activeParams: { mean: fitted.fit.mean, stddev: fitted.fit.stddev },
      config: CLIP,
      rng: lcg(5),
    })!;

    const margin =
      againstItself.ope.difference.stdErr > 0
        ? againstItself.ope.difference.estimate / againstItself.ope.difference.stdErr
        : 0;
    expect(margin).toBeLessThan(1);
  });

  it("holds out a person's rows from the model that scores them", () => {
    // Every row must be scored by a fit that never saw that person. Folds are
    // split on `clusterId`, so a person's rows land in exactly one fold, and
    // the fold counts have to add up to the rows used.
    const rows = world({
      rows: 600,
      loggedOfferProbability: 0.4,
      offerWeight: 0.2,
      contextInteraction: 0.3,
      people: 25,
    });

    const result = fitAndEvaluate({ rows, activeParams: NEVER_OFFER, config: CLIP, rng: lcg(6) })!;
    const { diagnostics, rowsUsed } = result.ope;
    expect(diagnostics.foldRows.reduce((sum, n) => sum + n, 0)).toBe(rowsUsed);
    expect(diagnostics.clusters).toBe(25);
    // No person may appear in two folds, so the per-fold people must sum to
    // the total rather than exceed it.
    expect(diagnostics.foldClusters.reduce((sum, n) => sum + n, 0)).toBe(25);
  });

  it("counts rows it cannot use rather than dropping them silently", () => {
    const base = world({ rows: 20, loggedOfferProbability: 0.5, offerWeight: 0.1, contextInteraction: 0 });
    const broken: OpeRow[] = [
      ...base,
      // A propensity of zero would divide by zero.
      { ...base[0]!, propensity: 0 },
      // A chosen arm that is not in the action set: the row and its candidate
      // list disagree.
      { ...base[1]!, chosenId: "missing" },
      // A vector from a different feature specification.
      {
        ...base[2]!,
        arms: [
          { id: "none", features: [1, 0] },
          { id: "offer", features: [1, 1] },
        ],
      },
      { ...base[3]!, reward: Number.NaN },
    ];

    const result = fitAndEvaluate({ rows: broken, activeParams: NEVER_OFFER, config: CLIP, rng: lcg(7) })!;
    expect(result.ope.rowsSkipped).toBe(4);
    expect(result.ope.rowsUsed).toBe(20);
  });

  it("returns null rather than an estimate it cannot make", () => {
    expect(
      fitAndEvaluate({ rows: [], activeParams: NEVER_OFFER, config: CLIP, rng: lcg(8) }),
    ).toBeNull();

    // Everyone in one fold: there is no honest estimate to be had, only an
    // in-sample one, and "not yet" is the answer a training run records.
    const onePerson = world({ rows: 50, loggedOfferProbability: 0.5, offerWeight: 0.2, contextInteraction: 0, people: 1 });
    expect(
      fitAndEvaluate({ rows: onePerson, activeParams: NEVER_OFFER, config: CLIP, rng: lcg(9) }),
    ).toBeNull();
  });

  it("reports how much of the data the estimate actually rests on", () => {
    // A logged policy that almost never offered leaves a candidate that wants
    // to offer extrapolating from a handful of rows. The row count would not
    // say so; the effective sample size does.
    const balanced = world({ rows: 800, loggedOfferProbability: 0.5, offerWeight: 0.4, contextInteraction: 0, seed: 21 });
    const lopsided = world({ rows: 800, loggedOfferProbability: 0.06, offerWeight: 0.4, contextInteraction: 0, seed: 21 });

    const a = fitAndEvaluate({ rows: balanced, activeParams: NEVER_OFFER, config: CLIP, rng: lcg(10) })!;
    const b = fitAndEvaluate({ rows: lopsided, activeParams: NEVER_OFFER, config: CLIP, rng: lcg(10) })!;

    expect(a.ope.diagnostics.effectiveSampleSize).toBeGreaterThan(
      b.ope.diagnostics.effectiveSampleSize,
    );
    expect(b.ope.diagnostics.maxObservedWeight).toBeGreaterThan(
      a.ope.diagnostics.maxObservedWeight,
    );
  });

  it("bounds a single row's influence", () => {
    const rows = world({ rows: 400, loggedOfferProbability: 0.03, offerWeight: 0.5, contextInteraction: 0 });
    const result = fitAndEvaluate({
      rows,
      activeParams: ALWAYS_OFFER,
      config: { ...CLIP, maxWeight: 5 },
      rng: lcg(11),
    })!;
    expect(result.ope.diagnostics.weightsClipped).toBeGreaterThan(0);
    // Clipping is a bias-for-variance trade, so the count has to be visible:
    // a run where most rows hit the ceiling is doing less work than its row
    // count suggests.
    expect(result.ope.diagnostics.maxObservedWeight).toBeGreaterThan(5);
  });

  it("summarises the logged rewards without a model", () => {
    const rows = world({ rows: 300, loggedOfferProbability: 0.5, offerWeight: 0.4, contextInteraction: 0 });
    const result = fitAndEvaluate({ rows, activeParams: NEVER_OFFER, config: CLIP, rng: lcg(12) })!;

    const byArm = new Map(result.ope.diagnostics.rewardByArm.map((row) => [row.arm, row]));
    expect(byArm.get("offer")!.meanReward).toBeGreaterThan(byArm.get("none")!.meanReward);
    expect(byArm.get("none")!.meanReward).toBeCloseTo(0.2, 1);
  });
});
