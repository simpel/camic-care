import { runAndPersistRetrievalEval } from "evals/retrieval/run-and-persist";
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
 * The run itself is `runAndPersistRetrievalEval` — shared with the nightly
 * `/api/cron/retrieval-calibration` job, which auto-applies the two bars within
 * guardrails. Same runner, same metrics, same stored payload, so the button an
 * admin presses and the job that writes thresholds unattended can never be
 * measuring different things. What stays here is only how *this* surface answers
 * a refusal (the two 409s below) and which numbers it puts on the page.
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

  const result = await runAndPersistRetrievalEval();

  // Refuse rather than report zeroes. Against an unembedded catalogue every case
  // returns nothing and every metric reads 0%, which looks like a retrieval
  // regression instead of a missing prerequisite — the same confusion that let
  // preview serve an unembedded catalogue for weeks.
  //
  // Two different problems needing two different answers. Conflating them sent a
  // real user to the "Embed stale" button on a database with nothing to embed,
  // where it correctly reported "0 embedded, 0 already current" and looked broken.
  if (result.status === "no_cues") {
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
  if (result.status === "no_embedded_cues") {
    return Response.json(
      {
        error:
          `This database has ${result.cueCount} cues and none embedded, so every case would return ` +
          'nothing. Embed them with "Embed stale" on /admin/cues.',
      },
      { status: 409 },
    );
  }

  const { metrics, thresholdSweep, gateSweep, recommendedThreshold, recommendedGateBar } =
    result.summary;
  const { policy } = result;

  return Response.json({
    runId: result.runId,
    embeddedCues: result.embeddedCount,
    totalCues: result.cueCount,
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
