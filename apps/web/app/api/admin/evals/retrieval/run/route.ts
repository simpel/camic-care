import { prisma } from "@repo/db";
import { RETRIEVAL_CASES } from "evals/retrieval";
import { runRetrievalCases } from "evals/retrieval/runner";
import { retrievalRunCreateData, summariseRetrievalRun } from "evals/retrieval/persist";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Runs the retrieval eval and returns its calibration recommendation.
 *
 * This exists because the CLI can't be the only entry point. The suite's whole
 * purpose is to calibrate `SuggestionPolicy.minMatchSimilarity`, and doing that
 * needs two things at once: a catalogue with embedded cues, and working AI
 * Gateway auth. A deployed environment has both — Gateway auth comes from the
 * platform's OIDC token, the same path the preview build's cue embedding already
 * uses. A laptop generally has neither, which is why the threshold shipped
 * uncalibrated.
 *
 * Unlike the chat-guardrails run alongside it, this needs no `EVAL_USER_ID` and
 * spends no credits: `embedQuery` is a sanctioned exception to run-llm's
 * metering, so the only cost is one embedding call per case.
 *
 * Shares `runRetrievalCases`, the metric functions, the sweep candidate lists and
 * the persisted payload with the CLI, so the two cannot report different numbers
 * for the same database or store a run with different contents. The last two
 * used to be duplicated here and had already drifted.
 */
/** One sequential embedding call per case — 53 today, so tens of seconds rather
 * than minutes —
 * comfortably inside this. Set explicitly anyway so growing the case set is a
 * deliberate decision against a stated ceiling rather than a surprise. */
export const maxDuration = 300;

export async function POST() {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  // Refuse rather than report zeroes. Against an unembedded catalogue every case
  // returns nothing and every metric reads 0%, which looks like a retrieval
  // regression instead of a missing prerequisite — the same confusion that let
  // preview serve an unembedded catalogue for weeks.
  const [cueCount, embeddedCount] = await Promise.all([
    prisma.techniqueCue.count(),
    prisma.techniqueCue.count({ where: { NOT: { embeddingSourceHash: null } } }),
  ]);
  // Two different problems needing two different answers. Conflating them sent a
  // real user to the "Embed stale" button on a database with nothing to embed,
  // where it correctly reported "0 embedded, 0 already current" and looked broken.
  if (cueCount === 0) {
    return Response.json(
      {
        error:
          "This database has no cues at all, so there is nothing to embed and nothing to " +
          'search. Seed the catalogue first — "Seed catalogue" on /admin/cues, or ' +
          "`pnpm --filter @repo/ai exec tsx --conditions react-server " +
          "scripts/seed-content-and-embed.ts`. Nothing seeds production automatically: " +
          "seed-if-preview.mjs is preview-only and prisma/seed/index.ts refuses to run in " +
          "production by design.",
      },
      { status: 409 },
    );
  }
  if (embeddedCount === 0) {
    return Response.json(
      {
        error:
          `This database has ${cueCount} cues and none embedded, so every case would return ` +
          'nothing. Embed them with "Embed stale" on /admin/cues.',
      },
      { status: 409 },
    );
  }

  const startedAt = new Date();
  const { outcomes, policy } = await runRetrievalCases(RETRIEVAL_CASES);

  // Metrics and both sweeps in one call, shared with the CLI — including the
  // sweep candidate lists, which used to be a second copy living here. The
  // sweeps cost nothing beyond the pass that just happened: every candidate is
  // scored against the per-case scores already recorded at the floor.
  const summary = summariseRetrievalRun(outcomes);
  const { metrics, thresholdSweep, gateSweep, recommendedThreshold, recommendedGateBar } = summary;

  const run = await prisma.retrievalEvalRun.create({
    data: retrievalRunCreateData({ outcomes, summary, policy, startedAt }),
    select: { id: true },
  });

  return Response.json({
    runId: run.id,
    embeddedCues: embeddedCount,
    totalCues: cueCount,
    totalCases: metrics.totalCases,
    passed: metrics.passed,
    recallAt1: metrics.recallAt1,
    recallAt5: metrics.recallAt5,
    mrr: metrics.mrr,
    meanTopScore: metrics.meanTopScore,
    tierViolations: metrics.tierViolations,
    durationViolations: metrics.durationViolations,
    forbiddenHits: metrics.forbiddenHits,
    gateViolations: metrics.gateViolations,
    byRegister: metrics.byRegister,
    currentThreshold: policy.minMatchSimilarity,
    recommendedThreshold: recommendedThreshold?.threshold ?? null,
    sweep: thresholdSweep,
    currentGateBar: policy.minProximity,
    recommendedGateBar: recommendedGateBar?.bar ?? null,
    gateSweep,
  });
}
