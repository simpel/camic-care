import { NextResponse } from "next/server";
import { refreshSuggestionPolicyCache } from "@repo/ai";
import { prisma } from "@repo/db";
import { updateSuggestionPolicy, type UpdateSuggestionPolicyInput } from "@repo/db/queries";
import { recommendGateBar, recommendThreshold } from "evals/retrieval/metrics";
import { runAndPersistRetrievalEval } from "evals/retrieval/run-and-persist";
import {
  decideRetrievalCalibration,
  type CalibrationField,
} from "@/src/features/api/cron/retrieval-calibration/decide";

/**
 * Nightly self-calibration of the suggestion gate's two threshold bars.
 *
 * `SuggestionPolicy.minProximity` and `minMatchSimilarity` used to be tuned by
 * an admin typing numbers into a form — advanced settings, on a weighted-cosine
 * scale nobody has intuition for, when there is already an eval that answers the
 * question numerically (`evals/src/retrieval/`, and see
 * `docs/architecture/technique-retrieval.md` §6). So this runs that eval and
 * applies its answer, within guardrails.
 *
 * **This is the second piece of code in the product that writes config
 * unattended, and it is modelled on the first.** `reconcileModelRates`
 * (`packages/ai/src/reconciliation.ts`) has the shape reviewers here expect, and
 * every one of its properties is reproduced: a bounded auto-apply band and a
 * minimum-evidence floor (`decide.ts`), a pure `{ applied, reason }` decision
 * whose reason is prose for a human and is never branched on, an audit row
 * written **whether or not** it applied — "recorded but held back" has to be as
 * visible as "changed" — and an explicit cache invalidation right after the
 * write.
 *
 * Two things here are specific to this policy row and easy to get wrong:
 *
 * 1. **Both bars are applied in one `updateSuggestionPolicy` call.** That
 *    function does `version: { increment: 1 }`, and `/admin/suggestions` raises a
 *    "policy changed mid-period" alert whenever `SuggestionGateEvent.policyVersion`
 *    varies within the window it is showing. Two saves would bump the version
 *    twice and trip that alert on every single run.
 * 2. **`updatedBy` gets a sentinel, not a user id.** `CALIBRATION_UPDATED_BY`
 *    below; the field's doc comment in `schema.prisma` records that it is no
 *    longer always a `User.id`.
 *
 * Scheduled at 04:30 UTC, after `cue-embeddings` at 03:15 — the eval measures a
 * catalogue, and measuring a half-embedded one produces confident numbers about
 * nothing (`runAndPersistRetrievalEval` refuses outright on a fully unembedded
 * one).
 */

/** One sequential embedding call per case — the same ceiling
 * `/api/admin/evals/retrieval/run` sets for the same work. */
export const maxDuration = 300;

/** Written to `SuggestionPolicy.updatedBy` in place of a user id. Prefixed
 * `cron:` so anything reading that column can tell a system writer from a
 * person without a lookup — see the field's doc comment in `schema.prisma`. */
const CALIBRATION_UPDATED_BY = "cron:retrieval-calibration";

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();

  // Read the previous run *before* starting this one, so "previous" can't
  // accidentally mean the run this invocation is about to write.
  const previousRun = await prisma.retrievalEvalRun.findFirst({
    orderBy: { startedAt: "desc" },
    select: { forbiddenHits: true },
  });

  const result = await runAndPersistRetrievalEval();

  let evaluated = 0;
  let applied = 0;
  let recorded = 0;
  let skipped = 0;
  let failed = 0;
  let runId: string | null = null;
  let policyVersionBefore: number | null = null;
  let policyVersionAfter: number | null = null;

  if (result.status === "ran") {
    const { summary, policy } = result;
    runId = result.runId;
    policyVersionBefore = policy.version;

    // Re-derived from the run's stored sweeps rather than read off columns, for
    // the reason `persist.ts` gives for storing sweeps and not conclusions: how
    // a bar is chosen will change, and re-deriving means such a change applies
    // to every run already recorded. Same two functions `/admin/suggestions`
    // calls when it shows an admin the recommendation.
    const recommended: Record<CalibrationField, number | null> = {
      minProximity: recommendGateBar(summary.gateSweep)?.bar ?? null,
      minMatchSimilarity: recommendThreshold(summary.thresholdSweep)?.threshold ?? null,
    };

    const decision = decideRetrievalCalibration({
      gradedCases: summary.metrics.totalCases,
      tierViolations: summary.metrics.tierViolations,
      forbiddenHits: summary.metrics.forbiddenHits,
      previousForbiddenHits: previousRun?.forbiddenHits ?? null,
      current: {
        minProximity: policy.minProximity,
        minMatchSimilarity: policy.minMatchSimilarity,
      },
      recommended,
    });

    evaluated = decision.decisions.length;
    skipped = decision.skipped.length;

    // One write for both bars — see note 1 in this file's header. Built field by
    // field rather than by spreading the decisions, so the update payload stays
    // a checked `UpdateSuggestionPolicyInput` and this route can never widen
    // into writing a field `decide.ts` was not asked about.
    const toApply = decision.decisions.filter((row) => row.applied);
    if (toApply.length > 0) {
      const update: UpdateSuggestionPolicyInput = {};
      for (const row of toApply) {
        if (row.field === "minProximity") update.minProximity = row.toValue;
        else update.minMatchSimilarity = row.toValue;
      }

      const saved = await updateSuggestionPolicy(update, CALIBRATION_UPDATED_BY);
      policyVersionAfter = saved.version;

      // Immediately, not on the 60s TTL: this process has just made its own
      // cached policy wrong, and `reconcileModelRates` refreshes its rate cache
      // in exactly the same place for exactly the same reason.
      await refreshSuggestionPolicyCache();
    }

    for (const row of decision.decisions) {
      // Per-row, so one failed audit write costs one row rather than the whole
      // run's record — including the rows for bars that were already written.
      try {
        await prisma.suggestionPolicyAdjustment.create({
          data: {
            runId,
            field: row.field,
            fromValue: row.fromValue,
            toValue: row.toValue,
            recommendedValue: row.recommendedValue,
            applied: row.applied,
            reason: row.reason,
            policyVersionBefore: policy.version,
            // Null for a held-back decision even in a run where the sibling bar
            // did apply and did bump the version: this row changed nothing.
            policyVersionAfter: row.applied ? policyVersionAfter : null,
          },
        });
        if (row.applied) applied += 1;
        else recorded += 1;
      } catch (err) {
        failed += 1;
        console.error(
          `[cron/retrieval-calibration] failed to record adjustment for ${row.field} (run ${runId})`,
          err,
        );
      }
    }
  }

  console.log(
    `[cron/retrieval-calibration] done status=${result.status} runId=${runId ?? "none"} ` +
      `evaluated=${evaluated} applied=${applied} recorded=${recorded} skipped=${skipped} ` +
      `failed=${failed} policyVersionBefore=${policyVersionBefore ?? "none"} ` +
      `policyVersionAfter=${policyVersionAfter ?? "none"} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({
    status: result.status,
    runId,
    evaluated,
    applied,
    recorded,
    skipped,
    failed,
    policyVersionBefore,
    policyVersionAfter,
  });
}
