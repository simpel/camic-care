import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import { getEntitlements } from "@repo/billing";
import { INSIGHT_KINDS, refreshInsight } from "@repo/ai/insights";

// Up to three `runGenerateObject` calls (themes/effectiveness/patterns) per
// candidate profile, times up to CANDIDATE_LIMIT profiles — the heaviest of
// the daily content-generating crons alongside reports/summaries.
export const maxDuration = 300;

/** Candidate profiles examined per run. Most candidates end up cheap: each
 * kind's own fingerprint check (see `refreshInsight`) no-ops the ones whose
 * specific inputs didn't actually move. */
const CANDIDATE_LIMIT = 500;

/** Stop starting new profiles once this much of maxDuration is spent, leaving
 * headroom for the in-flight compute to finish. Anything still due is picked
 * up by the next daily run — its own fingerprint stays unchanged, so nothing
 * is lost by deferring one more day. */
const TIME_BUDGET_MS = 240_000;

/** How far back to look for "changed since last run" — a little over the
 * daily cadence so a slow previous run or clock drift can't leave a gap. */
const LOOKBACK_MS = 25 * 60 * 60 * 1000;

/**
 * Profiles with any insights-relevant activity since `since` — the same four
 * source tables the insight `fingerprint()` (`packages/ai/src/insights/
 * get-insight.ts`) reads: technique usages, mood check-ins, saved Claude
 * conversation summaries, and in-app chat threads. One `userId` per candidate
 * profile (a profile's first user, same resolution `usage-alerts` uses).
 */
async function loadCandidateUserIds(since: Date): Promise<string[]> {
  const [usageProfiles, checkinProfiles, summaryProfiles, threadProfiles] = await Promise.all([
    prisma.techniqueUsage.findMany({
      where: { createdAt: { gte: since } },
      distinct: ["profileId"],
      select: { profileId: true },
      take: CANDIDATE_LIMIT,
    }),
    prisma.moodCheckin.findMany({
      where: { createdAt: { gte: since } },
      distinct: ["profileId"],
      select: { profileId: true },
      take: CANDIDATE_LIMIT,
    }),
    prisma.conversationSummary.findMany({
      where: { source: "claude", createdAt: { gte: since } },
      distinct: ["profileId"],
      select: { profileId: true },
      take: CANDIDATE_LIMIT,
    }),
    prisma.chatThread.findMany({
      where: { updatedAt: { gte: since } },
      distinct: ["profileId"],
      select: { profileId: true },
      take: CANDIDATE_LIMIT,
    }),
  ]);

  const profileIds = [
    ...new Set([
      ...usageProfiles.map((p) => p.profileId),
      ...checkinProfiles.map((p) => p.profileId),
      ...summaryProfiles.map((p) => p.profileId),
      ...threadProfiles.map((p) => p.profileId),
    ]),
  ].slice(0, CANDIDATE_LIMIT);

  const users = await prisma.user.findMany({
    where: { profileId: { in: profileIds } },
    distinct: ["profileId"],
    select: { id: true },
  });

  return users.map((u) => u.id);
}

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  const since = new Date(started - LOOKBACK_MS);
  const userIds = await loadCandidateUserIds(since);

  let processed = 0;
  let skipped = 0;
  let refreshed = 0;
  let failed = 0;
  let exhaustedBudget = false;

  for (const userId of userIds) {
    if (Date.now() - started >= TIME_BUDGET_MS) {
      exhaustedBudget = true;
      break;
    }
    processed += 1;

    // Skip the LLM entirely for an account with no credits — refreshInsight
    // would just fall back to the stale cached row anyway (see its own
    // entitlement check), so this saves the fingerprint/grounding queries
    // for a call that can't compute.
    const entitlements = await getEntitlements(userId);
    if (!entitlements.canUseLlm) {
      skipped += 1;
      continue;
    }

    for (const kind of INSIGHT_KINDS) {
      try {
        await refreshInsight(userId, kind);
        refreshed += 1;
      } catch (err) {
        failed += 1;
        console.error(`[cron/insights-refresh] failed for user ${userId} kind ${kind}`, err);
      }
    }
  }

  console.log(
    `[cron/insights-refresh] done candidates=${userIds.length} processed=${processed} skipped=${skipped} refreshed=${refreshed} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({
    candidates: userIds.length,
    processed,
    skipped,
    refreshed,
    failed,
    exhaustedBudget,
  });
}
