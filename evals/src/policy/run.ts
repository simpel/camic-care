/**
 * Policy simulator CLI.
 *
 * Spends nothing. No database, no AI Gateway key, no credits, no model call —
 * the whole decision loop runs against a scripted world, so this is cheap
 * enough to run on every push and is the one eval suite that gates CI.
 *
 * Usage:
 *   pnpm --filter evals policy
 *   pnpm --filter evals policy -- --seed 7 --people 60 --days 8
 *   pnpm --filter evals policy -- --floor 0.02 --budget 3
 *   pnpm --filter evals policy -- --weights
 *   pnpm --filter evals policy -- --floors
 *
 * What each mode answers:
 *
 * - the default: does a learned policy beat always-offer, never-offer and
 *   uniform-random on the world's own welfare, and how much of the myopic
 *   optimum does it capture?
 * - `--weights`: are the reward weights pointed at the right thing? Trains
 *   under candidate weight sets and reports the welfare each one buys.
 * - `--floors`: are the promotion rule's floors set anywhere near right? Runs
 *   the loop across seeds and counts promotions that helped against
 *   promotions that hurt.
 */
import {
  BASELINE_IDS,
  comparePolicies,
  pairwise,
  row,
  standardPolicies,
} from "./compare";
import { DEFAULT_ROUNDS, learnPolicy } from "./learn";
import { NEVER_OFFER } from "./policies";
import { sweepFloors, sweepWeights } from "./sweeps";
import { DEFAULT_WORLD, type WorldConfig } from "./world";

function numberFlag(argv: string[], name: string, fallback: number): number {
  const index = argv.indexOf(`--${name}`);
  if (index < 0) return fallback;
  const value = Number(argv[index + 1]);
  return Number.isFinite(value) ? value : fallback;
}

function pct(value: number | null): string {
  return value === null ? "     —" : `${(value * 100).toFixed(1)}%`.padStart(6);
}

function num(value: number | null, places = 4): string {
  return value === null ? "—".padStart(8) : value.toFixed(places).padStart(8);
}

function main(): void {
  const argv = process.argv.slice(2);
  const seed = numberFlag(argv, "seed", 1);
  const config: WorldConfig = {
    ...DEFAULT_WORLD,
    people: numberFlag(argv, "people", DEFAULT_WORLD.people),
    days: numberFlag(argv, "days", DEFAULT_WORLD.days),
    turnsPerDay: numberFlag(argv, "turns", DEFAULT_WORLD.turnsPerDay),
    // Exposed because the exploration floor turned out to be the most
    // consequential number in the whole configuration, and arguing about it
    // without being able to vary it is how it got picked in the first place.
    maxOffersPerDay: numberFlag(argv, "budget", DEFAULT_WORLD.maxOffersPerDay),
    propensityFloor: numberFlag(argv, "floor", DEFAULT_WORLD.propensityFloor),
    explorationTemper: numberFlag(argv, "temper", DEFAULT_WORLD.explorationTemper),
  };
  const rounds = numberFlag(argv, "rounds", DEFAULT_ROUNDS);

  if (argv.includes("--weights")) {
    runWeights(config, seed, rounds);
    return;
  }
  if (argv.includes("--floors")) {
    runFloors(config, seed, rounds);
    return;
  }
  runComparison(config, seed, rounds);
}

function runComparison(config: WorldConfig, seed: number, rounds: number): void {
  console.log(
    `World: ${config.people} people × ${config.days} days × ${config.turnsPerDay} turns ` +
      `(seed ${seed}), ${config.maxOffersPerDay} offers/day, spacing ` +
      `${config.minTurnsBetweenOffers}, floor ${config.propensityFloor}, ` +
      `temper ${config.explorationTemper}.\n`,
  );

  const learned = learnPolicy({ config, seed, rounds });

  console.log("── Training rounds ──");
  console.log(
    "  round     rows  people   Δ value    ±s.e.   margin  promoted  served welfare  noise σ   post σ",
  );
  for (const entry of learned.rounds) {
    console.log(
      `  ${String(entry.round).padStart(5)} ${String(entry.rowsUsed).padStart(8)} ` +
        `${String(entry.clusters).padStart(7)} ${num(entry.differenceEstimate)} ` +
        `${num(entry.differenceStdErr)} ${num(entry.marginStdErrs, 2)} ` +
        `${(entry.promoted ? "yes" : "no").padStart(9)} ${num(entry.servedWelfarePerTurn)} ` +
        `${num(entry.noiseStddev, 3)} ${num(entry.meanPosteriorStddev, 4)}`,
    );
  }
  const lastRefusal = [...learned.rounds].reverse().find((entry) => !entry.promoted);
  if (lastRefusal) {
    console.log(`\n  Last refusal (round ${lastRefusal.round}): ${lastRefusal.reason}`);
  }
  console.log(`\n  ${learned.promotions} of ${learned.rounds.length} rounds promoted.`);

  // Held-out cohorts: the comparison must not be run on the people the policy
  // was fitted from, for the same reason the estimator cross-fits. Three of
  // them rather than one, because whether offering is worth anything at all
  // varies between cohorts and a single draw can rank two policies the way
  // that draw happened to fall.
  const holdoutSeeds = [seed + 777, seed + 778, seed + 779];
  const comparison = comparePolicies({
    config,
    seed: holdoutSeeds,
    policies: standardPolicies(learned.params, config),
  });

  console.log(`\n── Held-out cohorts (seeds ${holdoutSeeds.join(", ")}) ──`);
  console.log(
    "  policy                          welfare/turn   lift    ±s.e.  s.e.s   offers   veto  agree  reward",
  );
  for (const entry of comparison.rows) {
    console.log(
      `  ${entry.policyLabel.padEnd(30)} ${num(entry.welfarePerTurn)}  ` +
        `${num(entry.liftPerTurn)} ${num(entry.liftStdErr)} ${num(entry.liftStdErrs, 1)} ` +
        `${String(entry.offersDelivered).padStart(7)} ${String(entry.vetoes).padStart(6)} ` +
        `${pct(entry.offerAgreement)} ${num(entry.rewardPerDecision, 3)}`,
    );
  }
  console.log(`\n  Lift is against ${comparison.referenceId}, paired per person.`);

  const learnedRow = row(comparison, "learned");
  const oracleRow = row(comparison, "myopic-optimal");
  const neverRow = row(comparison, NEVER_OFFER.id);
  // Guarded rather than divided blindly. When the reference point adds nothing
  // over staying quiet there is no headroom to express a fraction of, and the
  // ratio explodes into a meaningless number — which is a statement about the
  // world's calibration, so say that instead.
  const headroom = oracleRow.welfarePerTurn - neverRow.welfarePerTurn;
  if (headroom > Math.abs(neverRow.welfarePerTurn) * 0.05) {
    const captured = (learnedRow.welfarePerTurn - neverRow.welfarePerTurn) / headroom;
    console.log(
      `  Of the welfare the myopic optimum adds over staying quiet, the learned policy ` +
        `captures ${(captured * 100).toFixed(0)}%.`,
    );
  } else {
    console.log(
      `  The myopic optimum adds nothing over staying quiet in this world, so there is no ` +
        `headroom to capture a fraction of. That is a finding about the world's ` +
        `calibration, not about the policy — check the cost constants in world.ts.`,
    );
  }
  console.log(
    `  Reward-to-welfare correlation on matured decisions: ` +
      `${num(learnedRow.rewardWelfareCorrelation, 3)} — see --weights.`,
  );

  console.log(`\n── The claim: the learned policy beats all three baselines ──`);
  // Per-person totals put back on a per-turn scale, so the numbers here read
  // against the welfare column above.
  const turnsPerPerson = config.days * config.turnsPerDay;
  let beaten = 0;
  for (const baseline of BASELINE_IDS) {
    const contrast = pairwise(comparison, "learned", baseline);
    const won = contrast.mean > 0;
    if (won) beaten += 1;
    console.log(
      `  ${won ? "✓" : "✗"} vs ${baseline.padEnd(16)} ${num(contrast.mean / turnsPerPerson)} ` +
        `per turn, ${num(contrast.stdErrs, 1)} standard errors over ${contrast.n} people`,
    );
  }
  if (beaten < 3) {
    console.error(
      `\nThe learned policy beat ${beaten} of 3 baselines. That is the claim this suite ` +
        `exists to check, so it is a failure rather than a score.`,
    );
    process.exitCode = 1;
  }
}


function runWeights(config: WorldConfig, seed: number, rounds: number): void {
  console.log(
    "Sweeping reward weights. Each row trains a policy under one weight set and\n" +
      "measures the welfare it captures — welfare being the world's own accounting,\n" +
      "which no weight set can see. The question is which weights point at it best.\n",
  );
  const result = sweepWeights({ config, seed, rounds });
  console.log(
    "  weights                     welfare/turn   lift    s.e.s   corr   offers  agree",
  );
  for (const entry of result.rows) {
    console.log(
      `  ${entry.label.padEnd(26)} ${num(entry.welfarePerTurn)}  ` +
        `${num(entry.liftPerTurn)} ${num(entry.liftStdErrs, 1)} ` +
        `${num(entry.rewardWelfareCorrelation, 3)} ${String(entry.offersDelivered).padStart(7)} ` +
        `${pct(entry.offerAgreement)}`,
    );
  }
  console.log(`\n  Best by welfare: ${result.best.label}.`);
  console.log(`  ${result.verdict}`);
}

function runFloors(config: WorldConfig, seed: number, rounds: number): void {
  console.log(
    "Calibrating the promotion floors. Each row runs the whole loop across several\n" +
      "seeds at one setting and counts what the rule did: promotions that raised the\n" +
      "world's welfare, promotions that lowered it, and improvements it declined.\n",
  );
  const result = sweepFloors({ config, seed, rounds });
  console.log(
    "  margin   rows   seeds  promotions  helped  hurt   missed   mean Δ welfare",
  );
  for (const entry of result.rows) {
    console.log(
      `  ${entry.promotionMarginStdErrs.toFixed(1).padStart(6)} ${String(entry.minTrainingRows).padStart(6)} ` +
        `${String(entry.seeds).padStart(7)} ${String(entry.promotions).padStart(11)} ` +
        `${String(entry.promotionsHelped).padStart(7)} ${String(entry.promotionsHurt).padStart(5)} ` +
        `${String(entry.improvementsDeclined).padStart(8)} ${num(entry.meanWelfareDelta)}`,
    );
  }
  console.log(`\n  ${result.verdict}`);
}

main();
