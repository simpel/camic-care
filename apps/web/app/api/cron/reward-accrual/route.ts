import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import {
  listMaturableDecisions,
  settleDecisionReward,
  REWARD_WINDOW_TURNS,
} from "@repo/db/queries";
import { CURRENT_REWARD_VERSION } from "@repo/ai/jitai/reward";
import { accrueReward, type AccrualObservations } from "@/src/features/api/cron/reward-accrual/accrue";

/**
 * Closes the loop: turns decisions whose outcome window has passed into rewards.
 *
 * Runs before `policy-training` will, and after `offer-retention` has swept
 * unanswered offers to `ignored` — that ordering is load-bearing. An offer still
 * `pending` when this runs has an unknown outcome, and this refuses to score it
 * rather than reading the sweep's absence as somebody's disinterest.
 *
 * **Nothing here is optional bookkeeping.** A decision without a settled reward
 * is invisible to training, so a job that quietly fails leaves the policy
 * learning from a shrinking, non-random subset of its own behaviour — the
 * decisions whose outcomes happened to be easy to observe. That is worse than
 * learning from nothing, which is why every failure is counted and reported
 * rather than logged and forgotten.
 *
 * Bounded per run, oldest first, so a backlog drains in the order it
 * accumulated and one invocation cannot become unbounded work.
 */
export const maxDuration = 300;

/** Decisions scored per run. At hundreds of decisions a day this drains a day's
 * worth in one pass with room to spare; the bound exists so an outage that
 * paused this job for a week cannot turn the first run afterwards into a
 * five-minute timeout. */
const BATCH_SIZE = 500;

export async function GET(request: Request) {
  // Fail closed: an unset or empty CRON_SECRET must never read as "no auth
  // required" — every request is rejected until it is configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const now = new Date();

  const due = await listMaturableDecisions(now, BATCH_SIZE);

  let matured = 0;
  let voided = 0;
  let failed = 0;

  for (const decision of due) {
    try {
      const observations = await observe(decision, now);
      const result = accrueReward(observations, {
        stateAvailable: decision.state !== null,
        rewardVersion: CURRENT_REWARD_VERSION,
      });

      if (result.status === "void") {
        await settleDecisionReward({
          decisionPointId: decision.id,
          status: "void",
          at: now,
          components: { voidReason: result.reason },
        });
        voided += 1;
        continue;
      }

      await settleDecisionReward({
        decisionPointId: decision.id,
        status: "mature",
        reward: result.reward.total,
        rewardVersion: result.reward.version,
        components: {
          terms: result.reward.terms,
          unmeasured: result.reward.unmeasured,
        },
        at: now,
      });
      matured += 1;
    } catch (err) {
      // Per-decision, so one unreadable row costs only itself. Counted and
      // returned rather than only logged: a rising failure count is the signal
      // that training is quietly narrowing.
      console.error(`[cron/reward-accrual] failed to settle ${decision.id}`, err);
      failed += 1;
    }
  }

  console.log(
    `[cron/reward-accrual] done due=${due.length} matured=${matured} voided=${voided} ` +
      `failed=${failed} durationMs=${Date.now() - startedAt}`,
  );

  return NextResponse.json({ due: due.length, matured, voided, failed });
}

/**
 * Gathers what happened after one decision.
 *
 * Everything except the session lookup comes from rows already loaded or from
 * the decision's own stored state, so this is one query per decision at most —
 * and none at all for a decision that offered nothing and led nowhere.
 */
async function observe(
  decision: Awaited<ReturnType<typeof listMaturableDecisions>>[number],
  now: Date,
): Promise<AccrualObservations> {
  const state = (decision.state ?? {}) as Record<string, unknown>;
  const numberOr = (key: string): number | null => {
    const value = state[key];
    // `-1` is the state vector's "no measurement" sentinel; it must not travel
    // any further as if it were a reading.
    return typeof value === "number" && value !== -1 ? value : null;
  };

  const windowEnd = new Date(
    Math.min(now.getTime(), decision.createdAt.getTime() + 48 * 60 * 60 * 1000),
  );

  // The turns that followed, for the proximity proxy — read from their own
  // stored states rather than re-embedding anything.
  const following = await prisma.decisionPoint.findMany({
    where: {
      profileId: decision.profileId,
      threadId: decision.threadId,
      createdAt: { gt: decision.createdAt, lte: windowEnd },
    },
    orderBy: { createdAt: "asc" },
    take: REWARD_WINDOW_TURNS,
    select: { state: true },
  });

  const followingVulnerability = following
    .map((row) => {
      const value = (row.state as Record<string, unknown> | null)?.vulnerability;
      return typeof value === "number" && value !== -1 ? value : null;
    })
    .filter((value): value is number => value !== null);

  // Any practice in the window, prompted or not. This is what gives the quiet
  // arm something to earn: a person who reaches for a technique on their own is
  // an outcome, and a reward that could not see it would make silence
  // permanently worthless.
  const [practice, session] = await Promise.all([
    prisma.techniqueUsage.count({
      where: {
        profileId: decision.profileId,
        createdAt: { gt: decision.createdAt, lte: windowEnd },
      },
    }),
    decision.startedThreadId
      ? prisma.chatThread.findUnique({
          where: { id: decision.startedThreadId },
          select: {
            status: true,
            practiceRatings: { select: { phase: true, distress: true } },
          },
        })
      : Promise.resolve(null),
  ]);

  const pre = session?.practiceRatings.find((r) => r.phase === "pre")?.distress ?? null;
  const post = session?.practiceRatings.find((r) => r.phase === "post")?.distress ?? null;

  return {
    action: decision.action,
    offerOutcome: decision.offerOutcome,
    sessionCompleted: session?.status === "completed",
    preDistress: pre,
    postDistress: post,
    vulnerabilityAtDecision: numberOr("vulnerability"),
    // The best the following turns reached, not the last: what matters is
    // whether the conversation got anywhere near settling, and the final turn
    // of a window is an arbitrary place to stop reading.
    vulnerabilityAfter:
      followingVulnerability.length > 0 ? Math.min(...followingVulnerability) : null,
    dosage: typeof state.dosage === "number" ? state.dosage : 0,
    practisedUnprompted: practice > 0,
  };
}
