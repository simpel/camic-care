import { NextResponse } from "next/server";
import { draftCuesForTechnique } from "@repo/ai/cue-drafting";
import { UsageLimitError } from "@repo/billing";
import { prisma } from "@repo/db";
import { getMissClusters, getTechniqueSearchPolicy } from "@repo/db/queries";
import {
  MAX_OUTSTANDING_DRAFTS,
  MAX_TECHNIQUES_PER_RUN,
  planCueDrafting,
  selectCuesToWrite,
} from "@/src/features/api/cron/cue-drafting/plan";

/**
 * Weekly: draft cues for the techniques people keep almost reaching, and park
 * them in `/admin/cues`' review queue.
 *
 * This closes a loop whose three pieces already existed and were never
 * connected. `getMissClusters` (`admin-retrieval-metrics.ts`) says *which*
 * technique a near-miss search was reaching toward — that is what the stored
 * query embedding is for. `draftCuesForTechnique` (`@repo/ai/cue-drafting`)
 * proposes wording. And the review queue — `listUnreviewedCues`,
 * `CueReviewQueue`, `approveCues` — was complete, working machinery that
 * **nothing in the repo had ever written a row for**: no code anywhere created a
 * `TechniqueCue` with `origin: "llm_drafted"`, so the queue, its stat tile and
 * `RetrievalConfig.useUnreviewedCues` were all producers-of-nothing. This route
 * is the producer.
 *
 * Why this is worth more than tuning a threshold: a bar decides which of the
 * techniques we *can* find get shown. A cue decides whether a technique can be
 * found at all, and a miss cluster is a person who needed one and was handed
 * "nothing in the catalogue matches this".
 *
 * **The safety property, and why unattended drafting is acceptable at all: what
 * this writes cannot reach a single conversation until a human approves it.**
 * Rows are written `origin: "llm_drafted"`, `reviewedAt: null`, and
 * **deliberately not embedded**. Two independent things hold the line, and both
 * were verified before this route was written rather than assumed:
 *
 * - `cueGate()` (`packages/db/src/queries/technique-search.ts`) appends
 *   `AND (c.origin <> 'llm_drafted' OR c."reviewedAt" IS NOT NULL)` to both
 *   both halves of `retrieveCandidates` — the ranking and the proximity the
 *   policy reads — so an unreviewed draft
 *   is invisible to ranking *and* to the proximity probe.
 * - Every cue query also requires `embedding IS NOT NULL`, and nothing here
 *   embeds. `approveCues` (`src/features/admin/cues/actions.ts`) is what embeds
 *   a draft, at the moment a human accepts it — which is also why not embedding
 *   here costs nothing later.
 *
 * The single escape hatch is `RetrievalConfig.useUnreviewedCues`, which an
 * admin sets knowingly. If either of those two conditions is ever relaxed, this
 * job stops being safe to run unattended — that is the thing to check before
 * touching `cueGate`.
 *
 * Credits: drafting is open-ended generation, so it is metered through
 * `run-llm.ts` like everything else (`packages/ai/AGENTS.md` — the
 * `embedText`/`embedQuery` exception explicitly does not extend to it), which
 * means it needs an account with credits. There is no user behind catalogue
 * curation, so it runs as `EVAL_USER_ID`, the disposable seeded account
 * (`packages/db/prisma/seed/eval-user.ts`) whose whole purpose is scripted
 * spending. **An unset `EVAL_USER_ID` is not an error** — it is an environment
 * where this job simply isn't configured, and a preview branch throwing a 500
 * every Monday would be noise, not information.
 *
 * Scheduled 05:00 UTC Mondays: weekly because a week is roughly how long a
 * batch of drafts takes to be reviewed and, once approved, to show up as fewer
 * misses; Monday morning because the queue it fills is something a person sits
 * down to.
 */

/** One `generateObject` call per technique, up to five, plus the near-miss KNN.
 * Same ceiling as the other model-calling crons. */
export const maxDuration = 300;

/** How far back the near-miss clusters are read. Matches
 * `OFFER_EMBEDDING_RETENTION_DAYS` (`technique-offers.ts`), because that is how
 * long an offer keeps the query embedding this analysis is built on — asking for
 * a longer window would silently narrow to the same 30 days while looking like
 * it had more evidence behind it. */
const MISS_WINDOW_DAYS = 30;

/** More clusters than the run can act on, so a technique skipped for a full
 * review queue lets the next-worst one through instead of shrinking the run. */
const MISS_CLUSTER_LIMIT = MAX_TECHNIQUES_PER_RUN * 3;

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();

  const userId = process.env.EVAL_USER_ID;
  if (!userId) {
    console.log(
      `[cron/cue-drafting] done status=not_configured reason=eval_user_unset ` +
        `durationMs=${Date.now() - started}`,
    );
    return NextResponse.json({ status: "not_configured", reason: "eval_user_unset" });
  }

  // One query for both numbers the ceiling arithmetic needs — the global
  // outstanding count and the per-technique breakdown — so the two can't
  // disagree about a queue that is being reviewed while this runs.
  const pendingRows = await prisma.techniqueCue.groupBy({
    by: ["techniqueId"],
    where: { origin: "llm_drafted", reviewedAt: null },
    _count: { _all: true },
  });
  const pendingByTechnique = new Map(pendingRows.map((row) => [row.techniqueId, row._count._all]));
  const outstandingDrafts = pendingRows.reduce((sum, row) => sum + row._count._all, 0);

  // Checked here as well as inside `planCueDrafting` — the plan owns the rule
  // (and is unit-tested on it), this owns not paying for the near-miss KNN scan
  // over every stored query embedding when nothing could be written anyway.
  if (outstandingDrafts >= MAX_OUTSTANDING_DRAFTS) {
    console.log(
      `[cron/cue-drafting] done status=queue_full outstanding=${outstandingDrafts} ` +
        `ceiling=${MAX_OUTSTANDING_DRAFTS} durationMs=${Date.now() - started}`,
    );
    return NextResponse.json({
      status: "queue_full",
      outstanding: outstandingDrafts,
      ceiling: MAX_OUTSTANDING_DRAFTS,
      targeted: 0,
      drafted: 0,
      written: 0,
      skipped: 0,
      failed: 0,
    });
  }

  const to = new Date();
  const from = new Date(to.getTime() - MISS_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  // The live `minMatchSimilarity` rather than a constant: a "miss" is by
  // definition an offer that scored below the bar people are actually being
  // served on, and that bar moves — `/api/cron/retrieval-calibration` writes it
  // nightly.
  const policy = await getTechniqueSearchPolicy();
  const clusters = await getMissClusters(from, to, policy.minMatchSimilarity, MISS_CLUSTER_LIMIT);

  const plan = planCueDrafting({ clusters, pendingByTechnique, outstandingDrafts });

  let drafted = 0;
  let written = 0;
  let failed = 0;

  for (const target of plan.targets) {
    // Per-technique, so one bad technique (a model returning unparseable output,
    // a Gateway hiccup) costs that technique's drafts rather than the run's.
    try {
      // Read fresh per technique rather than in one bulk query up front: the
      // list is small, and reading it next to the write is what keeps the dedup
      // honest against an admin authoring cues while this runs.
      const existing = await prisma.techniqueCue.findMany({
        where: { techniqueId: target.techniqueId },
        select: { text: true },
      });

      const candidates = await draftCuesForTechnique({
        techniqueId: target.techniqueId,
        userId,
        count: target.requested,
      });
      drafted += candidates.length;

      const toWrite = selectCuesToWrite({
        drafted: candidates,
        existingTexts: existing.map((cue) => cue.text),
        limit: target.requested,
      });
      if (toWrite.length === 0) continue;

      // No `weight` and no embedding, both deliberate. The weight dial belongs
      // to whoever approves the cue — they are the one who can judge how
      // precise it is — and `approveCues` embeds on approval, which is the
      // moment the cue starts affecting what anyone is offered.
      const result = await prisma.techniqueCue.createMany({
        data: toWrite.map((cue) => ({
          techniqueId: target.techniqueId,
          kind: cue.kind,
          text: cue.text,
          origin: "llm_drafted" as const,
          reviewedAt: null,
        })),
      });
      written += result.count;
    } catch (err) {
      failed += 1;
      console.error(
        `[cron/cue-drafting] failed to draft cues for ${target.techniqueSlug}`,
        err,
      );
      // Out of credits is a fact about the account, not about this technique, so
      // every remaining target would fail the same way — and each failure still
      // costs a reserve attempt. Stop rather than fail four more times.
      if (err instanceof UsageLimitError) break;
    }
  }

  // Normally "ran": the ceiling short-circuit above is the only thing that
  // halts a plan, and it returns before this. Read off the plan anyway so the
  // two can't disagree if that check ever moves.
  const status = plan.haltedReason ? "halted" : "ran";

  console.log(
    `[cron/cue-drafting] done status=${status} outstanding=${outstandingDrafts} ` +
      `clusters=${clusters.length} targeted=${plan.targets.length} drafted=${drafted} ` +
      `written=${written} skipped=${plan.skipped.length} failed=${failed} ` +
      `durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({
    status,
    haltedReason: plan.haltedReason,
    outstanding: outstandingDrafts,
    clusters: clusters.length,
    targeted: plan.targets.length,
    drafted,
    written,
    skipped: plan.skipped.length,
    failed,
    // The prose behind that count. One line per skipped technique, in the
    // response rather than the log so the single done-line stays scannable —
    // this is what a manual run of the route shows you when it decided to do
    // less than you expected.
    skippedReasons: plan.skipped.map((row) => `${row.techniqueName}: ${row.reason}`),
  });
}
