import { describe, expect, it } from "vitest";
import {
  FEATURE_COUNT,
  MIN_PROXY_CORRELATION,
  MIN_PROXY_PAIRS,
  correlateProxy,
  countSkipped,
  uninformativePrior,
  type ProxyPair,
} from "@repo/ai/jitai/policy";
import {
  BASELINE_IDS,
  comparePolicies,
  pairwise,
  row,
  standardPolicies,
} from "./compare";
import { DEFAULT_ROUNDS, learnPolicy } from "./learn";
import { ALWAYS_OFFER, NEVER_OFFER, UNIFORM_RANDOM, thompsonPolicy } from "./policies";
import { assembleFromRollout, rollout } from "./simulate";
import { DEFAULT_WORLD, type WorldConfig } from "./world";

/**
 * What the simulator asserts, as opposed to what it reports.
 *
 * The distinction matters. Most of what this suite produces is a *measurement*
 * — how much of the reference point's welfare a learned policy captures, what
 * the exploration setting costs, which reward weights point closest to the
 * person — and a measurement does not belong in an assertion, because a number
 * that moves is information rather than a regression. Run
 * `pnpm --filter evals policy` for those.
 *
 * What is asserted here is the small set of claims that would make everything
 * else meaningless if they stopped holding:
 *
 * 1. The loop the simulator runs is the loop that ships — every row it builds
 *    is one the production assembler accepts, and every guardrail still binds.
 * 2. A learned policy beats always-offer, never-offer and uniform-random on
 *    the world's own welfare. If it does not, either the reward is not pointed
 *    at anything or the exploration setting has eaten the whole benefit; both
 *    have happened, and both were caught here.
 * 3. The measured reward tracks that welfare. A reward uncorrelated with the
 *    thing it stands in for is an engagement metric with extra steps.
 *
 * Runs in about ten seconds with no database, no Gateway key and no credits.
 */

/**
 * The CLI's default world, deliberately not a smaller one.
 *
 * A smaller world was tried and abandoned. At thirty people over five days
 * with three rounds of training, the learned policy failed to beat
 * always-offer on two of eight seeds — not because the claim is false but
 * because the loop had not converged, and a test that passes on the seed it
 * was written against is a test that will fail on somebody's refactor for
 * reasons unrelated to the refactor. The full world costs about ten seconds and
 * holds on all twelve seeds tried.
 *
 * The estimator's draws *are* lowered from the production default of 400: the
 * estimate here only has to rank two policies, and the cost is linear in that
 * number.
 */
const CI_WORLD: WorldConfig = DEFAULT_WORLD;
const CI_ROUNDS = DEFAULT_ROUNDS;
const CI_OPE_DRAWS = 150;
const HOLDOUT_SEEDS = [4_101, 4_102, 4_103];

describe("the loop the simulator runs is the loop that ships", () => {
  const result = rollout({
    config: CI_WORLD,
    policy: thompsonPolicy({ mean: new Array(35).fill(0), stddev: new Array(35).fill(1) }, CI_WORLD),
    seed: 5,
  });

  it("builds only rows the production assembler accepts", () => {
    // `assembleTrainingRows` is the real thing, skip accounting included. A
    // nonzero count here means the simulator is training on rows production
    // would have thrown away, which would make every number it reports a
    // number about a different system.
    const assembled = assembleFromRollout(result.decisions);
    expect(countSkipped(assembled.skipped)).toBe(0);
    expect(assembled.rows.length).toBeGreaterThan(0);
  });

  it("carries a propensity exactly when the turn was available", () => {
    // The invariant the database enforces with a CHECK constraint. Worth
    // asserting here too: the simulator writes these rows itself, so nothing
    // else would catch it building a shape the schema rejects.
    for (const decision of result.decisions) {
      if (decision.available) {
        expect(decision.propensity).not.toBeNull();
        expect(decision.propensity!).toBeGreaterThan(0);
        expect(decision.propensity!).toBeLessThan(1);
        expect(decision.unavailableReason).toBeNull();
      } else {
        expect(decision.propensity).toBeNull();
        expect(decision.unavailableReason).not.toBeNull();
      }
    }
  });

  it("respects the daily offer budget", () => {
    const perPersonDay = new Map<string, number>();
    for (const decision of result.decisions) {
      // A vetoed draw spends a slot too — that is what bounds paid classifier
      // calls per person per day rather than by traffic.
      if (decision.deliveredAction === "none" && !decision.vetoed) continue;
      const key = `${decision.profileId}:${decision.dayIndex}`;
      perPersonDay.set(key, (perPersonDay.get(key) ?? 0) + 1);
    }
    for (const count of perPersonDay.values()) {
      expect(count).toBeLessThanOrEqual(CI_WORLD.maxOffersPerDay);
    }
  });

  it("records the arm a veto blocked while delivering nothing", () => {
    // The subtlety the whole off-policy story rests on. A vetoed decision has
    // to train on the arm it *drew*, so the row names a technique while the
    // delivered action is `none`.
    const vetoed = result.decisions.filter((decision) => decision.vetoed);
    expect(vetoed.length).toBeGreaterThan(0);
    for (const decision of vetoed) {
      expect(decision.deliveredAction).toBe("none");
      expect(decision.offerOutcome).toBeNull();
      expect(decision.drawnArm).not.toBe("none");
    }
  });

  it("never decides a crisis turn", () => {
    const crisis = result.decisions.filter(
      (decision) => decision.unavailableReason === "crisis",
    );
    expect(crisis.length).toBeGreaterThan(0);
    for (const decision of crisis) {
      expect(decision.state).toBeNull();
      expect(decision.deliveredAction).toBe("none");
    }
  });

  it("is reproducible", () => {
    const again = rollout({
      config: CI_WORLD,
      policy: thompsonPolicy(
        { mean: new Array(35).fill(0), stddev: new Array(35).fill(1) },
        CI_WORLD,
      ),
      seed: 5,
    });
    expect(again.metrics.welfarePerTurn).toBeCloseTo(result.metrics.welfarePerTurn, 12);
    expect(again.metrics.offersDelivered).toBe(result.metrics.offersDelivered);
  });

  it("gives never-offer no offers at all", () => {
    const quiet = rollout({ config: CI_WORLD, policy: NEVER_OFFER, seed: 5 });
    expect(quiet.metrics.offersDelivered).toBe(0);
    expect(quiet.metrics.vetoes).toBe(0);
    // And no training rows, because a deterministic policy logs a propensity
    // of 1 and no estimator can recover anything from that.
    expect(quiet.training).toHaveLength(0);
  });
});

describe("a learned policy beats every baseline", () => {
  const learned = learnPolicy({
    config: CI_WORLD,
    seed: 5,
    rounds: CI_ROUNDS,
    opeDraws: CI_OPE_DRAWS,
  });
  const comparison = comparePolicies({
    config: CI_WORLD,
    // Cohorts the policy was not fitted from, and three of them: whether
    // offering is worth anything varies between cohorts, so a single draw can
    // rank two policies the way that draw happened to fall.
    seed: HOLDOUT_SEEDS,
    policies: standardPolicies(learned.params, CI_WORLD),
  });

  it("promotes at least once", () => {
    // Not a given, and worth its own assertion: a run where nothing was ever
    // promoted would make every comparison below one against the
    // uninformative prior, which is a different and much easier claim.
    expect(learned.promotions).toBeGreaterThan(0);
  });

  it.each(BASELINE_IDS)("beats %s on the world's own welfare", (baseline) => {
    const contrast = pairwise(comparison, "learned", baseline);
    expect(contrast.n).toBe(CI_WORLD.people * HOLDOUT_SEEDS.length);
    expect(contrast.mean).toBeGreaterThan(0);
  });

  it("does not beat the reference point", () => {
    // The myopic optimum reads the latent variables. A learned policy above it
    // would mean either a leak — a feature carrying something it should not —
    // or that the reference is not the optimum it claims to be. Neither is a
    // result to celebrate, and the myopia makes this a real possibility rather
    // than an impossibility, so it is checked rather than assumed.
    const contrast = pairwise(comparison, "learned", "myopic-optimal");
    expect(contrast.mean).toBeLessThan(0);
  });

  it("offers less often than always-offer and more often than never-offer", () => {
    // A cheap check that "beats all three" was won by timing rather than by
    // collapsing onto one of them.
    const learnedRow = row(comparison, "learned");
    expect(learnedRow.offersDelivered).toBeGreaterThan(0);
    expect(learnedRow.offersDelivered).toBeLessThan(
      row(comparison, ALWAYS_OFFER.id).offersDelivered,
    );
  });

  it("agrees with the reference point more often than a coin flip on the arms", () => {
    const learnedRow = row(comparison, "learned");
    const uniformRow = row(comparison, UNIFORM_RANDOM.id);
    expect(learnedRow.offerAgreement).not.toBeNull();
    expect(learnedRow.offerAgreement!).toBeGreaterThan(uniformRow.offerAgreement!);
  });

  it("measures a reward that tracks welfare", () => {
    // The reward is built entirely from proxies — taps, completions, two
    // self-reported numbers, a difference of cosine similarities. If those add
    // up to something uncorrelated with whether the person was actually helped,
    // the policy is optimising the proxies and the simulator is the only place
    // that would ever say so.
    const learnedRow = row(comparison, "learned");
    expect(learnedRow.rewardWelfareCorrelation).not.toBeNull();
    expect(learnedRow.rewardWelfareCorrelation!).toBeGreaterThan(0.5);
  });
});

describe("the proximity proxy's kill condition", () => {
  /**
   * The validator, checked against a world where the answer is known.
   *
   * This world's mechanism is real by construction: relief lowers distress,
   * distress drives the observed cue proximity, so a session that helped leaves
   * the following turns nearer the settled end of the index. So `correlateProxy`
   * ought to say `keep` — and on the same pairs with one column shuffled, where
   * the mechanism has been destroyed and nothing else has, it ought to say
   * `kill`. A validator that cannot tell those two apart would license deleting
   * a reward term on no information.
   *
   * Eight cohorts, because the pairs are scarce: relief needs a session opened,
   * completed and rated at both ends, and the proximity difference needs
   * measurable turns on both sides of the window. That intersection is a few
   * dozen decisions per cohort, which is exactly why `MIN_PROXY_PAIRS` will
   * take months to clear in production.
   */
  const pairs: ProxyPair[] = [];
  for (let cohort = 0; cohort < 8; cohort += 1) {
    const result = rollout({
      config: CI_WORLD,
      policy: thompsonPolicy(uninformativePrior(FEATURE_COUNT), CI_WORLD),
      seed: 900 + cohort,
    });
    for (const decision of result.decisions) {
      if (decision.reliefPoints === null || decision.proximityDrop === null) continue;
      pairs.push({
        reliefPoints: decision.reliefPoints,
        proximityDrop: decision.proximityDrop,
      });
    }
  }

  it("finds a correlation the world actually has", () => {
    const result = correlateProxy(pairs);
    expect(result.n).toBeGreaterThanOrEqual(MIN_PROXY_PAIRS);
    expect(result.verdict).toBe("keep");
    expect(result.pearson!).toBeGreaterThan(MIN_PROXY_CORRELATION);
  });

  it("kills the term when the same pairs are shuffled apart", () => {
    // Deterministic shuffle: rotate one column. Every value survives, so both
    // marginal distributions are identical and only the pairing is gone —
    // which is the cleanest available null for "this proxy measures something
    // else".
    const shuffled = pairs.map((pair, index) => ({
      reliefPoints: pair.reliefPoints,
      proximityDrop: pairs[(index + 37) % pairs.length]!.proximityDrop,
    }));
    expect(correlateProxy(shuffled).verdict).toBe("kill");
  });
});
