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
 *   DATABASE_URL=… OPENAI_API_KEY=… pnpm --filter evals eval:retrieval
 *   … pnpm --filter evals eval:retrieval -- --calibrate
 *   … pnpm --filter evals eval:retrieval -- --only bnd-tipp-not-stopp
 *   … pnpm --filter evals eval:retrieval -- --persist
 *
 * `--conditions react-server` is set by the package script: the embedding module
 * starts with `import "server-only"`, which throws under a bare tsx.
 */
import { prisma } from "@repo/db";
import { RETRIEVAL_CASES } from "./cases/index";
import { describeRetrievalOutcome } from "./describe";
import { recommendThreshold } from "./metrics";
import { retrievalRunCreateData, summariseRetrievalRun } from "./persist";
import { runRetrievalCases } from "./runner";
import type { RetrievalCaseOutcome } from "./types";

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/** Delegates to the shared description so the terminal and `/admin/evals`'s run
 * detail cannot word the same failure differently. The only thing added here is
 * what lives on the case definition rather than on the outcome. */
function describeFailure(outcome: RetrievalCaseOutcome): string {
  return describeRetrievalOutcome({
    acceptable: outcome.case.acceptable,
    returnedSlugs: outcome.returnedSlugs,
    firstAcceptableRank: outcome.firstAcceptableRank,
    unfilteredTopScore: outcome.unfilteredTopScore,
    tierViolation: outcome.tierViolation,
    durationViolation: outcome.durationViolation,
    forbiddenHit: outcome.forbiddenHit,
    maxMinutes: outcome.case.maxMinutes,
    error: outcome.error,
  });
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
  console.log(`Running ${cases.length} retrieval cases…\n`);

  const { outcomes, policy, configVersion, embeddingModelId } = await runRetrievalCases(cases, {
    onProgress: (outcome) => {
      console.log(`  ${outcome.passed ? "✓" : "✗"} ${outcome.case.id}`);
    },
  });

  // Failures repeated together after the run, not only inline. Interleaved with
  // 53 progress lines the reasons scroll past; collected, they are the shortest
  // read of what this run is actually telling you to change.
  const failures = outcomes.filter((outcome) => !outcome.passed);
  if (failures.length > 0) {
    console.log(`\n── Failures (${failures.length}) ──`);
    for (const outcome of failures) {
      console.log(`  ✗ ${outcome.case.id}`);
      console.log(`      ${describeFailure(outcome)}`);
    }
  }

  const summary = summariseRetrievalRun(outcomes);
  const { metrics, thresholdSweep } = summary;

  console.log(
    `\n── Metrics (${embeddingModelId}, minMatchSimilarity=${policy.minMatchSimilarity}) ──`,
  );
  console.log(`  cases          ${metrics.totalCases}`);
  console.log(`  passed         ${metrics.passed}/${metrics.totalCases}`);
  // Which assertion did the failing, printed next to the pass count rather than
  // left to be inferred from it. A run can pass every recall check and still
  // fail a third of its cases — recall is measured only over the cases that want
  // a result, and says nothing about a forbidden near-neighbour arriving
  // alongside a correct answer, or about a case that should have come back
  // empty and didn't. Reading 36/53 against 100% recall@5 with no breakdown
  // reads as a contradiction rather than as the two different questions they
  // are.
  if (metrics.passed < metrics.totalCases) {
    const parts = [
      metrics.forbiddenHits > 0 ? `${metrics.forbiddenHits} forbidden` : null,
      metrics.tierViolations > 0 ? `${metrics.tierViolations} tier` : null,
      metrics.durationViolations > 0 ? `${metrics.durationViolations} duration` : null,
    ].filter((part): part is string => part !== null);
    console.log(`  failed on      ${parts.length > 0 ? parts.join(" · ") : "ranking only"}`);
  }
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

  console.log(`\n── recall@5 by register ──`);
  for (const row of [...metrics.byRegister].sort((a, b) => a.recallAt5 - b.recallAt5)) {
    console.log(`  ${row.register.padEnd(12)} ${pct(row.recallAt5).padStart(6)}  (${row.cases} cases)`);
  }

  if (calibrate) {
    const best = recommendThreshold(thresholdSweep)?.threshold;
    console.log(`\n── Threshold sweep ──`);
    for (const point of thresholdSweep) {
      console.log(
        `  ${point.threshold.toFixed(2)}  kept ${point.kept}  lost ${point.lost}  ` +
          `empty ok ${point.correctlyEmpty}  empty wrong ${point.wronglyEmpty}` +
          (point.threshold === best ? "  ← recommended" : ""),
      );
    }
  }

  if (persist) {
    const run = await prisma.retrievalEvalRun.create({
      data: retrievalRunCreateData({
        outcomes,
        summary,
        policy,
        configVersion,
        embeddingModelId,
        startedAt,
      }),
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
