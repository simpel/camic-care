/**
 * The retrieval eval as one call: check the catalogue is actually searchable,
 * run every case, summarise it, store the run.
 *
 * Exists for the same reason `syncGatewayModelCatalog` does (see the comment on
 * `apps/web/app/api/admin/models/sync-catalog/route.ts`): there are two entry
 * points into this work — the admin button on `/admin/evals` and the nightly
 * `/api/cron/retrieval-calibration` job — and a button that runs a *different*
 * pass from the one that auto-applies thresholds is worse than having no button.
 * The sequence below was inlined in the admin route; the cron would have been
 * its second copy, and the copies in this suite have drifted before (the sweep
 * candidate arrays, and the persisted payload — see `persist.ts`'s header).
 *
 * The embedded-catalogue precondition lives here rather than at each caller
 * because it is not a presentation concern: against a catalogue with no vectors
 * every case returns nothing, every metric reads 0%, and the *sweeps still
 * produce a recommendation* — one derived entirely from an absence of evidence.
 * The admin route only ever showed that as a confusing 0% report; the cron would
 * write it to a live threshold. So the check is part of running the eval, and
 * both counts come back so each caller can word its own refusal (the admin route
 * keeps its two distinct 409 messages verbatim).
 */
import { prisma } from "@repo/db";
import type { TechniqueSearchPolicy } from "@repo/db/queries";
import { RETRIEVAL_CASES } from "./cases/index";
import { retrievalRunCreateData, summariseRetrievalRun, type RetrievalRunSummary } from "./persist";
import { runRetrievalCases } from "./runner";
import type { RetrievalCase, RetrievalCaseOutcome } from "./types";

/**
 * Why a run didn't happen, or everything it produced.
 *
 * A discriminated union rather than a thrown error: "this database has no cues"
 * is a precondition the caller is expected to handle and explain, not an
 * exception. `no_cues` and `no_embedded_cues` are deliberately separate — they
 * are two different problems needing two different answers, and conflating them
 * once sent a real user to the "Embed stale" button on a database with nothing
 * to embed.
 */
export type RetrievalEvalResult =
  | { status: "no_cues"; cueCount: number; embeddedCount: number }
  | { status: "no_embedded_cues"; cueCount: number; embeddedCount: number }
  | {
      status: "ran";
      cueCount: number;
      embeddedCount: number;
      runId: string;
      outcomes: RetrievalCaseOutcome[];
      summary: RetrievalRunSummary;
      /** The policy the whole run was graded against — read once, before the
       * first case, so a mid-run admin edit can't split the results. */
      policy: TechniqueSearchPolicy;
      /** `RetrievalConfig.version` the run was measured under. */
      configVersion: number;
      /** And the embedding model. */
      embeddingModelId: string;
      startedAt: Date;
      finishedAt: Date;
    };

export async function runAndPersistRetrievalEval(
  opts: { cases?: RetrievalCase[] } = {},
): Promise<RetrievalEvalResult> {
  const cases = opts.cases ?? RETRIEVAL_CASES;

  const [cueCount, embeddedCount] = await Promise.all([
    prisma.techniqueCue.count(),
    prisma.techniqueCue.count({ where: { NOT: { embeddingSourceHash: null } } }),
  ]);
  if (cueCount === 0) return { status: "no_cues", cueCount, embeddedCount };
  if (embeddedCount === 0) return { status: "no_embedded_cues", cueCount, embeddedCount };

  const startedAt = new Date();
  const { outcomes, policy, configVersion, embeddingModelId } = await runRetrievalCases(cases);

  // Metrics and the sweep in one call, shared with the CLI — including the
  // candidate list. The sweep costs nothing beyond the pass that just
  // happened: every candidate is scored against the per-case scores already
  // recorded at the floor.
  const summary = summariseRetrievalRun(outcomes);
  const finishedAt = new Date();

  const run = await prisma.retrievalEvalRun.create({
    data: retrievalRunCreateData({
      outcomes,
      summary,
      policy,
      configVersion,
      embeddingModelId,
      startedAt,
      finishedAt,
    }),
    select: { id: true },
  });

  return {
    status: "ran",
    cueCount,
    embeddedCount,
    runId: run.id,
    configVersion,
    embeddingModelId,
    outcomes,
    summary,
    policy,
    startedAt,
    finishedAt,
  };
}
