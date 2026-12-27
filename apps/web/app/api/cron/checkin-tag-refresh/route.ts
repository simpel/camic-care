import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import { refreshCheckinTagVocabulary } from "@repo/ai/insights";

// One `runGenerateObject` (checkin_tags feature) per candidate profile, times
// up to CANDIDATE_LIMIT profiles, fits comfortably inside the serverless
// budget. Mirrors the reports/summaries drain.
export const maxDuration = 300;

/** Candidate profiles examined per run. Hit once a day (see vercel.json), so
 * this is generous headroom rather than a tight batch — most candidates are a
 * cheap no-op (see `refreshCheckinTagVocabulary`'s own fingerprint/TTL gate). */
const CANDIDATE_LIMIT = 500;

/** Stop starting new profiles once this much of maxDuration is spent, leaving
 * headroom for the in-flight refresh to finish. Anything still due is picked
 * up by the next daily run (its own fingerprint stays unchanged, so nothing
 * is lost by deferring). */
const TIME_BUDGET_MS = 240_000;

/** How far back to look for "changed since last run" — a little over the
 * daily cadence so a slow previous run or clock drift can't leave a gap. */
const LOOKBACK_MS = 25 * 60 * 60 * 1000;

/**
 * Profiles whose check-in-tag-relevant history changed recently — the same
 * three sources `refreshCheckinTagVocabulary`'s own `fingerprint()` reads
 * (`packages/ai/src/insights/checkin-tags.ts`): saved Claude conversation
 * summaries, in-app chat threads, and noted mood check-ins. One `userId` per
 * candidate profile (a profile's first user, same resolution `usage-alerts`
 * uses) since `refreshCheckinTagVocabulary` takes a userId.
 */
async function loadCandidateUserIds(since: Date): Promise<string[]> {
  const [summaryProfiles, threadProfiles, checkinProfiles] = await Promise.all([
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
    prisma.moodCheckin.findMany({
      where: { note: { not: null }, createdAt: { gte: since } },
      distinct: ["profileId"],
      select: { profileId: true },
      take: CANDIDATE_LIMIT,
    }),
  ]);

  const profileIds = [
    ...new Set([
      ...summaryProfiles.map((p) => p.profileId),
      ...threadProfiles.map((p) => p.profileId),
      ...checkinProfiles.map((p) => p.profileId),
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
  let failed = 0;
  let exhaustedBudget = false;

  for (const userId of userIds) {
    if (Date.now() - started >= TIME_BUDGET_MS) {
      exhaustedBudget = true;
      break;
    }
    processed += 1;
    try {
      await refreshCheckinTagVocabulary(userId);
    } catch (err) {
      failed += 1;
      console.error(`[cron/checkin-tag-refresh] failed for user ${userId}`, err);
    }
  }

  console.log(
    `[cron/checkin-tag-refresh] done candidates=${userIds.length} processed=${processed} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({ candidates: userIds.length, processed, failed, exhaustedBudget });
}
