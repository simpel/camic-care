import {
  CURRENT_REWARD_VERSION,
  MIN_TRAINING_CLUSTERS,
  REWARD_WEIGHTS,
  type PolicyParams,
  type RewardWeightTable,
  type RewardWeights,
} from "@repo/ai/jitai/policy";
import { comparePolicies, pairedDifference, row } from "./compare";
import { learnPolicy } from "./learn";
import { NEVER_OFFER, thompsonPolicy } from "./policies";
import { rollout, welfareByPerson } from "./simulate";
import type { WorldConfig } from "./world";

/**
 * The two questions the simulator was built to answer.
 *
 * Both are questions production cannot answer, and the reason is the same in
 * each case: the answer depends on a counterfactual. Whether a weight set is
 * pointed at the right thing depends on what would have happened to somebody
 * under different weights; whether a promotion floor is set right depends on
 * whether the candidates it refused would have helped. Neither is observable
 * from logged data, at any sample size, ever. A scripted world is not a
 * convenience here — it is the only place these can be asked.
 */

// ── 1. Are the reward weights pointed at the right thing? ──────────────────

/**
 * Candidate weight sets.
 *
 * Two things about the shipped weights are worth interrogating, and the
 * candidates below are built to separate them.
 *
 * **The benefit terms.** 0.60 of the mass sits on taps and completions against
 * 0.30 on measured relief. That is a defensible first guess and also exactly
 * the shape of an engagement metric, so the first question is whether moving
 * mass the other way buys more of what the world actually values.
 *
 * **The burden term.** `dosage` is normalised against `maxOffersPerDay`, which
 * ships at 2 — so a person offered twice in a day sits at a dosage of about 1
 * and stays there for a half-life of twelve turns. At a coefficient of -0.2
 * that is a fifth of a whole reward point charged against every offer, which
 * is comparable to the entire benefit of a session somebody completed. Nothing
 * chose that magnitude against a cost; the two numbers were set independently
 * and their product is what the policy actually optimises.
 *
 * The two controls matter as much as the candidates. `engagement only` deletes
 * relief and the proximity proxy outright — if it scores as well as the rest,
 * the benefit terms are decorative and something is wrong with the world or
 * the features. `relief only` deletes the compliance terms — if *that* wins
 * outright, the reward is over-weighting compliance and should be rewritten,
 * not nudged.
 */
export const WEIGHT_CANDIDATES: { label: string; weights: RewardWeights }[] = (() => {
  const shipped = REWARD_WEIGHTS[CURRENT_REWARD_VERSION]!;
  return [
    { label: `shipped (v${CURRENT_REWARD_VERSION})`, weights: shipped },
    {
      label: "relief-weighted",
      weights: { ...shipped, started: 0.2, completed: 0.15, relief: 0.55 },
    },
    {
      label: "relief-dominant",
      weights: { ...shipped, started: 0.1, completed: 0.1, relief: 0.7 },
    },
    { label: "relief only", weights: { ...shipped, started: 0, completed: 0, relief: 0.9 } },
    {
      label: "engagement only",
      weights: { ...shipped, relief: 0, proximityDrop: 0 },
    },
    { label: "no proximity proxy", weights: { ...shipped, proximityDrop: 0 } },
    { label: "burden doubled", weights: { ...shipped, burden: -0.4 } },
    { label: "burden halved", weights: { ...shipped, burden: -0.1 } },
    { label: "burden light", weights: { ...shipped, burden: -0.04 } },
    { label: "no burden", weights: { ...shipped, burden: 0 } },
    { label: "dismissal doubled", weights: { ...shipped, dismissed: -0.3 } },
    {
      label: "relief-weighted, light burden",
      weights: {
        ...shipped,
        started: 0.2,
        completed: 0.15,
        relief: 0.55,
        burden: -0.06,
      },
    },
  ];
})();

export type WeightSweepRow = {
  label: string;
  weights: RewardWeights;
  welfarePerTurn: number;
  liftPerTurn: number | null;
  liftStdErrs: number | null;
  rewardWelfareCorrelation: number | null;
  offersDelivered: number;
  offerAgreement: number | null;
  promotions: number;
};

export type WeightSweep = {
  rows: WeightSweepRow[];
  best: WeightSweepRow;
  shipped: WeightSweepRow;
  verdict: string;
};

export type SweepInput = {
  config: WorldConfig;
  seed: number;
  rounds?: number;
  /** Lowered from the estimator's own default in both sweeps: they run the
   * whole loop many times over, and the estimate only has to rank two
   * policies. Stated rather than silent, because a sweep whose numbers came
   * from a coarser estimator than the one that ships is a sweep with a caveat
   * on it. */
  opeDraws?: number;
};

const SWEEP_OPE_DRAWS = 200;

/**
 * Trains a policy under each candidate weight set and measures the welfare it
 * captures.
 *
 * The crucial detail: **welfare is scored identically for every row.** The
 * weight set changes what the policy is *trying* to maximise and nothing else.
 * So a row that scores badly is a row whose objective pointed somewhere other
 * than at the person, which is exactly the failure mode a reward built out of
 * observable proxies is prone to.
 */
export function sweepWeights(input: SweepInput): WeightSweep {
  const { config, seed, rounds = 3, opeDraws = SWEEP_OPE_DRAWS } = input;

  const rows: WeightSweepRow[] = WEIGHT_CANDIDATES.map((candidate) => {
    // A one-entry table under the current version number: a candidate weight
    // set is a prospective *version*, so it arrives the way a released one
    // would. See `computeReward`'s `table` parameter.
    const weightTable: RewardWeightTable = { [CURRENT_REWARD_VERSION]: candidate.weights };

    const learned = learnPolicy({ config, seed, rounds, weightTable, opeDraws });

    const comparison = comparePolicies({
      config,
      seed: seed + 777,
      policies: [
        NEVER_OFFER,
        thompsonPolicy(learned.params, config, { id: "learned" }),
      ],
      weightTable,
    });
    const learnedRow = row(comparison, "learned");

    return {
      label: candidate.label,
      weights: candidate.weights,
      welfarePerTurn: learnedRow.welfarePerTurn,
      liftPerTurn: learnedRow.liftPerTurn,
      liftStdErrs: learnedRow.liftStdErrs,
      rewardWelfareCorrelation: learnedRow.rewardWelfareCorrelation,
      offersDelivered: learnedRow.offersDelivered,
      offerAgreement: learnedRow.offerAgreement,
      promotions: learned.promotions,
    };
  });

  const best = [...rows].sort((a, b) => b.welfarePerTurn - a.welfarePerTurn)[0]!;
  const shipped = rows[0]!;

  return { rows, best, shipped, verdict: weightVerdict(rows, best, shipped) };
}

/**
 * What the sweep licenses saying.
 *
 * Deliberately conservative, and the reason is that this sweep has no error
 * bar of its own: each row is one learning run, so the spread between rows
 * includes the run-to-run variation of the whole loop. The `liftStdErrs`
 * column is the lift over staying quiet within a row, which is not the same
 * quantity as the difference between two rows. So the verdict only speaks up
 * when a row is far enough clear to survive that — and otherwise says the
 * weights are not distinguishable here, which is a finding rather than a
 * failure to find one.
 */
function weightVerdict(
  rows: WeightSweepRow[],
  best: WeightSweepRow,
  shipped: WeightSweepRow,
): string {
  const engagementOnly = rows.find((entry) => entry.label === "engagement only");
  const gap = best.welfarePerTurn - shipped.welfarePerTurn;
  const scale = Math.abs(shipped.welfarePerTurn) || 1;

  const parts: string[] = [];

  if (engagementOnly && engagementOnly.welfarePerTurn >= shipped.welfarePerTurn) {
    parts.push(
      "The control failed: deleting both benefit terms scored at least as well as the " +
        "shipped weights, which means the benefit terms are not doing the work this " +
        "sweep assumes. Read the world before reading the ranking.",
    );
  }

  if (best.label === shipped.label) {
    parts.push("The shipped weights won outright.");
  } else if (gap / scale < 0.1) {
    parts.push(
      `${best.label} came out ahead of the shipped weights by ${(
        (gap / scale) *
        100
      ).toFixed(0)}%, which is inside the run-to-run variation of a single learning ` +
        `run. Not a reason to change a released weight set.`,
    );
  } else {
    parts.push(
      `${best.label} captured ${((gap / scale) * 100).toFixed(0)}% more welfare than the ` +
        `shipped weights. Large enough to look at properly — re-run at more people and ` +
        `more seeds before adding a version, and remember that changing a weight means a ` +
        `new entry in REWARD_WEIGHTS rather than an edit to v${CURRENT_REWARD_VERSION}.`,
    );
  }

  return parts.join(" ");
}

// ── 2. Are the promotion floors set anywhere near right? ───────────────────

export type FloorSweepRow = {
  promotionMarginStdErrs: number;
  minTrainingRows: number;
  seeds: number;
  /** Candidates fitted, and what the rule did with them. */
  candidates: number;
  promotions: number;
  /** A promotion whose candidate genuinely raised welfare on a held-out
   * cohort, and one whose candidate lowered it. The second is the error the
   * floors exist to prevent. */
  promotionsHelped: number;
  promotionsHurt: number;
  /** A candidate the rule refused that would have raised welfare by more than
   * its own error bar. The error nobody notices, because a system that never
   * promotes looks like a system that is being careful. */
  improvementsDeclined: number;
  /** Mean welfare change across every promotion, per turn. */
  meanWelfareDelta: number | null;
};

export type FloorSweep = {
  rows: FloorSweepRow[];
  verdict: string;
};

/** The settings swept. The middle row is the deployed one. */
const MARGIN_CANDIDATES = [0, 0.5, 1, 2];
const FLOOR_SEEDS = 3;

/**
 * Runs the whole loop at several promotion margins and counts the rule's
 * mistakes in both directions.
 *
 * ## Why both directions
 *
 * A promotion rule has two ways to be wrong and only one of them is visible in
 * production. Promoting a policy that turns out worse leaves a trail — welfare
 * would fall, if anybody could measure welfare. Refusing a policy that would
 * have helped leaves nothing at all: the run records a refusal with a reason
 * that sounds prudent, and the improvement simply never happens. A floor set
 * too high is therefore the failure mode that could persist indefinitely
 * without anyone suspecting it, and it is the one this sweep exists to make
 * visible.
 *
 * ## What "helped" means here
 *
 * Each candidate is compared against the policy that was in service when it
 * was fitted, both run over the *same held-out cohort* with the same seed, and
 * the difference is paired per person. That is a direct welfare measurement,
 * not another off-policy estimate — the point is to check the estimator's
 * verdict against the truth, so reusing the estimator would be circular.
 */
export function sweepFloors(input: SweepInput): FloorSweep {
  const { config, seed, rounds = 3, opeDraws = SWEEP_OPE_DRAWS } = input;

  // A smaller cohort for the counterfactual than for training. The paired
  // per-person design is what buys the precision, not the head count, and this
  // runs twice per candidate per seed per setting.
  const holdout: WorldConfig = {
    ...config,
    people: Math.max(MIN_TRAINING_CLUSTERS, Math.round(config.people * 0.75)),
    days: Math.max(2, Math.round(config.days / 2)),
  };

  const rows = MARGIN_CANDIDATES.map((margin) => {
    let candidates = 0;
    let promotions = 0;
    let promotionsHelped = 0;
    let promotionsHurt = 0;
    let improvementsDeclined = 0;
    const deltas: number[] = [];

    for (let s = 0; s < FLOOR_SEEDS; s += 1) {
      const learned = learnPolicy({
        config,
        seed: seed + 100 * (s + 1),
        rounds,
        promotionMarginStdErrs: margin,
        opeDraws,
      });

      // Memoised, because consecutive rounds share parameters whenever nothing
      // was promoted, and a rollout is the expensive part.
      const welfare = welfareMemo(holdout, seed + 5_000 + s);

      for (const entry of learned.rounds) {
        if (!entry.candidateParams) continue;
        candidates += 1;
        const truth = pairedDifference(
          welfare(entry.candidateParams),
          welfare(entry.activeParams),
        );
        const turnsPerPerson = holdout.days * holdout.turnsPerDay;
        const perTurn = truth.mean / turnsPerPerson;
        // "Real" in both directions means clear of its own paired error bar.
        // Signing a difference the cohort cannot resolve would turn Monte-Carlo
        // noise into a verdict about a promotion rule.
        const resolved = truth.stdErr > 0 && Math.abs(truth.mean) > 1.96 * truth.stdErr;

        if (entry.promoted) {
          promotions += 1;
          deltas.push(perTurn);
          if (resolved && truth.mean > 0) promotionsHelped += 1;
          if (resolved && truth.mean < 0) promotionsHurt += 1;
        } else if (resolved && truth.mean > 0) {
          improvementsDeclined += 1;
        }
      }
    }

    return {
      promotionMarginStdErrs: margin,
      minTrainingRows: 500,
      seeds: FLOOR_SEEDS,
      candidates,
      promotions,
      promotionsHelped,
      promotionsHurt,
      improvementsDeclined,
      meanWelfareDelta:
        deltas.length > 0 ? deltas.reduce((sum, d) => sum + d, 0) / deltas.length : null,
    };
  });

  return { rows, verdict: floorVerdict(rows) };
}

/** Held-out welfare per person for a parameter set, computed once. */
function welfareMemo(
  config: WorldConfig,
  seed: number,
): (params: PolicyParams) => Map<number, number> {
  const cache = new Map<string, Map<number, number>>();
  return (params) => {
    const key = params.mean.map((value) => value.toFixed(6)).join(",");
    const hit = cache.get(key);
    if (hit) return hit;
    const result = rollout({
      config,
      policy: thompsonPolicy(params, config),
      seed,
    });
    const byPerson = welfareByPerson(result.decisions);
    cache.set(key, byPerson);
    return byPerson;
  };
}

function floorVerdict(rows: FloorSweepRow[]): string {
  const deployed = rows.find((entry) => entry.promotionMarginStdErrs === 1);
  if (!deployed) return "No row at the deployed margin.";

  if (deployed.candidates === 0) {
    return (
      "No candidate was fitted at any setting, so this says nothing about the margin — " +
      "it says the cohort is too small to clear the row and people floors. Raise " +
      "--people or --days and run it again."
    );
  }

  const plural = (count: number, one: string, many: string) =>
    `${count} ${count === 1 ? one : many}`;

  const parts = [
    `At the deployed margin of 1.0 standard error, ${deployed.promotions} of ` +
      `${deployed.candidates} candidates were promoted. Measured against the truth on a ` +
      `held-out cohort: ${deployed.promotionsHelped} helped, ${deployed.promotionsHurt} ` +
      `hurt, and ${plural(deployed.improvementsDeclined, "real improvement was", "real improvements were")} ` +
      `refused. The rest were differences the held-out cohort could not resolve either way.`,
  ];

  if (deployed.promotionsHurt > 0) {
    parts.push(
      "A promotion that lowered welfare is the failure the floors exist to prevent; " +
        "the rows above it say what a stricter margin would have cost.",
    );
  }
  if (deployed.improvementsDeclined > deployed.promotions) {
    parts.push(
      "More real improvements were refused than accepted, which is the invisible " +
        "failure: a learner that never promotes looks like a learner being careful.",
    );
  }
  if (deployed.promotionsHurt === 0 && deployed.improvementsDeclined === 0) {
    parts.push(
      "No error in either direction at this cohort size — which is a weak result " +
        "rather than a good one, since a sweep with nothing to separate the settings " +
        "cannot recommend one. Run it with more people and more seeds.",
    );
  }

  if (rows.every((entry) => entry.promotionsHurt === 0)) {
    parts.push(
      "No setting promoted a policy that lowered welfare, the loosest included. " +
        "That is the useful shape of this result: the paired contrast the rule reads " +
        "is reliable enough here that the margin is buying little, and what it costs " +
        "is visible in the refused column.",
    );
  }

  return parts.join(" ");
}
