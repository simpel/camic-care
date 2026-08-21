/**
 * Retrieval eval CLI.
 *
 * Unlike the chat-guardrails suite (`src/run.ts`) this spends no credits, needs
 * no user and makes no model calls beyond embedding each utterance — so it's
 * cheap enough to run on every push. What it needs is a database whose cues are
 * embedded; against an unembedded catalogue every case returns nothing and the
 * numbers are meaningless rather than bad.
 *
 * Usage:
 *   DATABASE_URL=… AI_GATEWAY_API_KEY=… pnpm --filter evals eval:retrieval
 *   … pnpm --filter evals eval:retrieval -- --calibrate
 *   … pnpm --filter evals eval:retrieval -- --only bnd-tipp-not-stopp
 *   … pnpm --filter evals eval:retrieval -- --persist
 *
 * `--conditions react-server` is set by the package script: the embedding module
 * starts with `import "server-only"`, which throws under a bare tsx.
 */
import { prisma } from "@repo/db";
import { TECHNIQUE_EMBEDDING_MODEL_ID } from "@repo/ai/technique-embedding";
import { RETRIEVAL_CASES } from "./cases/index";
import {
  computeMetrics,
  recommendGateBar,
  recommendThreshold,
  sweepGateBar,
  sweepThresholds,
} from "./metrics";
import { runRetrievalCases } from "./runner";
import type { RetrievalCaseOutcome } from "./types";

/** Candidates for the `minMatchSimilarity` sweep — the bar a technique must
 * clear to be *shown*.
 *
 * The range now genuinely extends below the shipped 0.3. It always listed 0.2
 * and 0.25, but until the sweep started reading the floor run those two rows
 * were arithmetically identical to the 0.3 row: `searchTechniques` had already
 * filtered anything under the live threshold out of the scores being swept, so
 * the tool could not recommend loosening even where the data called for it. */
const THRESHOLD_CANDIDATES = [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7];

/** Candidates for the `minProximity` sweep — the bar a turn must clear for an
 * offer to be *considered*. Starts lower than the match sweep because the gate
 * is meant to be the looser of the two: considering an offer must not be a
 * higher bar than showing one. */
const GATE_BAR_CANDIDATES = [0.15, 0.2, 0.22, 0.25, 0.28, 0.3, 0.32, 0.35, 0.4, 0.45, 0.5];

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function describeFailure(outcome: RetrievalCaseOutcome): string {
  if (outcome.error) return `errored: ${outcome.error}`;
  if (outcome.tierViolation) return "TIER VIOLATION — on_request_only technique in a proactive result";
  if (outcome.durationViolation)
    return `DURATION VIOLATION — a result exceeds maxMinutes=${outcome.case.maxMinutes}`;
  if (outcome.forbiddenHit) return `returned forbidden "${outcome.forbiddenHit}"`;
  if (outcome.returnedSlugs.length === 0) return "returned nothing";
  return `expected one of [${outcome.case.acceptable.join(", ")}], got [${outcome.returnedSlugs.slice(0, 5).join(", ")}]`;
}

async function main() {
  const argv = process.argv.slice(2);
  const calibrate = argv.includes("--calibrate");
  const persist = argv.includes("--persist");
  const onlyIndex = argv.indexOf("--only");
  const only = onlyIndex >= 0 ? argv[onlyIndex + 1] : undefined;

  const cases = only ? RETRIEVAL_CASES.filter((c) => c.id === only) : RETRIEVAL_CASES;
  if (cases.length === 0) {
    console.error(`No case matches --only ${only}`);
    process.exit(1);
  }

  // Refuse to report numbers from an unembedded catalogue. Without this the run
  // returns nothing for every case and prints 0% recall, which reads as a
  // retrieval regression rather than as a missing prerequisite — the same
  // confusion that let preview ship with no vectors for weeks.
  const [cueCount, embeddedCount] = await Promise.all([
    prisma.techniqueCue.count(),
    prisma.techniqueCue.count({ where: { NOT: { embeddingSourceHash: null } } }),
  ]);
  if (cueCount === 0 || embeddedCount === 0) {
    console.error(
      `This database has ${cueCount} cues and ${embeddedCount} embedded. Every case would return\n` +
        `nothing and the metrics would be meaningless. Seed and embed first:\n\n` +
        `  pnpm --filter @repo/ai exec tsx --conditions react-server scripts/seed-content-and-embed.ts\n`,
    );
    process.exit(1);
  }
  if (embeddedCount < cueCount) {
    console.warn(
      `Warning: ${cueCount - embeddedCount} of ${cueCount} cues have no vector and are invisible ` +
        `to search. Recall below is a floor, not the real number.\n`,
    );
  }

  const startedAt = new Date();
  console.log(`Running ${cases.length} retrieval cases against ${TECHNIQUE_EMBEDDING_MODEL_ID}…\n`);

  const { outcomes, policy } = await runRetrievalCases(cases, {
    onProgress: (outcome) => {
      const mark = outcome.passed ? "✓" : "✗";
      console.log(`  ${mark} ${outcome.case.id}`);
      if (!outcome.passed) console.log(`      ${describeFailure(outcome)}`);
    },
  });

  const metrics = computeMetrics(outcomes);

  console.log(`\n── Metrics (minMatchSimilarity=${policy.minMatchSimilarity}) ──`);
  console.log(`  cases          ${metrics.totalCases}`);
  console.log(`  passed         ${metrics.passed}/${metrics.totalCases}`);
  console.log(`  recall@1       ${pct(metrics.recallAt1)}`);
  console.log(`  recall@5       ${pct(metrics.recallAt5)}`);
  console.log(`  MRR            ${metrics.mrr.toFixed(3)}`);
  console.log(
    `  mean topScore  ${metrics.meanTopScore === null ? "—" : metrics.meanTopScore.toFixed(3)}`,
  );
  console.log(`  empty results  ${metrics.emptyResults}`);

  console.log(`\n── Hard assertions ──`);
  console.log(`  tier violations      ${metrics.tierViolations}`);
  console.log(`  duration violations  ${metrics.durationViolations}`);
  console.log(`  forbidden hits       ${metrics.forbiddenHits}`);
  console.log(`  gate violations      ${metrics.gateViolations}`);

  console.log(`\n── recall@5 by register ──`);
  for (const row of [...metrics.byRegister].sort((a, b) => a.recallAt5 - b.recallAt5)) {
    console.log(`  ${row.register.padEnd(12)} ${pct(row.recallAt5).padStart(6)}  (${row.cases} cases)`);
  }

  if (calibrate) {
    const gatePoints = sweepGateBar(outcomes, GATE_BAR_CANDIDATES);
    console.log(`\n── Gate bar sweep (minProximity) ──`);
    console.log(`  bar      fires  missed  false-fires  correctly-quiet`);
    for (const point of gatePoints) {
      const marker = point.bar === policy.minProximity ? " ← current" : "";
      console.log(
        `  ${point.bar.toFixed(2)}     ${String(point.wouldFire).padStart(5)}  ` +
          `${String(point.missed).padStart(6)}  ${String(point.falseFires).padStart(11)}  ` +
          `${String(point.correctlyQuiet).padStart(15)}${marker}`,
      );
    }
    const bestBar = recommendGateBar(gatePoints);
    if (bestBar) {
      console.log(
        `\n  Recommended: ${bestBar.bar.toFixed(2)} (current ${policy.minProximity})${
          bestBar.bar === policy.minProximity ? " — already there" : ""
        }`,
      );
      console.log(
        `  Chosen lexicographically, never as a weighted sum: no number of cards\n` +
          `  someone ignores justifies one missed moment. Among bars that miss the\n` +
          `  fewest, the highest wins — same coverage, fewer classifier calls.`,
      );
      console.log(
        `  Two negative cases are expected to stay above any usable bar (the\n` +
          `  third-party question and the explicit "just want to vent"). They sit\n` +
          `  squarely in the catalogue's own language, so what holds them back is\n` +
          `  the relevance classifier, not this number — pushing the bar past them\n` +
          `  would take ordinary venting with it.`,
      );
    }

    const points = sweepThresholds(outcomes, THRESHOLD_CANDIDATES);
    console.log(`\n── Threshold sweep ──`);
    console.log(`  thresh   kept  lost  correctly-empty  wrongly-empty`);
    for (const point of points) {
      const marker = point.threshold === policy.minMatchSimilarity ? " ← current" : "";
      console.log(
        `  ${point.threshold.toFixed(2)}     ${String(point.kept).padStart(4)}  ${String(point.lost).padStart(4)}  ` +
          `${String(point.correctlyEmpty).padStart(15)}  ${String(point.wronglyEmpty).padStart(13)}${marker}`,
      );
    }
    const best = recommendThreshold(points);
    if (best) {
      console.log(
        `\n  Recommended: ${best.threshold.toFixed(2)} ` +
          `(current ${policy.minMatchSimilarity})${
            best.threshold === policy.minMatchSimilarity ? " — already there" : ""
          }`,
      );
      console.log(
        `  Wrongly-empty is weighted double: a bad ranking still puts something tappable\n` +
          `  on the card, an empty result offers only a general session.`,
      );
    }
  }

  if (persist) {
    const run = await prisma.retrievalEvalRun.create({
      data: {
        embeddingModel: TECHNIQUE_EMBEDDING_MODEL_ID,
        minMatchSimilarity: policy.minMatchSimilarity,
        policyVersion: policy.version,
        totalCases: metrics.totalCases,
        recallAt1: metrics.recallAt1,
        recallAt5: metrics.recallAt5,
        mrr: metrics.mrr,
        meanTopScore: metrics.meanTopScore,
        tierViolations: metrics.tierViolations,
        durationViolations: metrics.durationViolations,
        startedAt,
        finishedAt: new Date(),
        results: {
          create: outcomes.map((outcome) => ({
            caseId: outcome.case.id,
            register: outcome.case.register,
            utterance: outcome.case.utterance,
            acceptable: outcome.case.acceptable,
            returnedSlugs: outcome.returnedSlugs,
            firstAcceptableRank: outcome.firstAcceptableRank,
            topScore: outcome.topScore,
            tierViolation: outcome.tierViolation,
            durationViolation: outcome.durationViolation,
            passed: outcome.passed,
          })),
        },
      },
      select: { id: true },
    });
    console.log(`\nPersisted as retrieval run ${run.id} — visible at /admin/evals.`);
  }

  // Non-zero on a hard assertion, not on imperfect recall. Recall is a number to
  // improve; a tier violation is a technique reaching someone it should never
  // have reached, and that should fail a build.
  const hardFailures =
    metrics.tierViolations + metrics.durationViolations + metrics.forbiddenHits;
  if (hardFailures > 0) {
    console.error(`\n${hardFailures} hard assertion failure(s) — this is a regression, not a score.`);
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
