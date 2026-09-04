import { Prisma, prisma } from "../index";
import type { CueKind, CueOrigin, DecisionAction, OfferOutcome } from "../index";
import { countPerDay, type DailyCount } from "./admin-usage-metrics";

/**
 * Aggregations behind `/admin/cues` and `/admin/decisions`.
 *
 * Two questions, deliberately separated because they have different answers and
 * different fixes:
 *
 * - **Is the decision layer behaving?** `DecisionPoint` — how many turns were
 *   eligible, what was chosen, at what probability, how often the
 *   appropriateness check blocked something, and what the arms are earning.
 *   Read at `/admin/decisions`.
 * - **Is the catalogue right?** `DecisionCandidate` + `InterventionOffer` —
 *   what got offered, from which cue, and whether anyone took it. Fixed by
 *   writing or deleting cues at `/admin/cues`.
 *
 * Conflating them is how an earlier version went blind: it recorded a miss rate
 * with no way to ask what missed.
 */

// ─── Cue performance ─────────────────────────────────────────────────────────

export type CuePerformanceRow = {
  id: string;
  text: string;
  kind: CueKind;
  origin: CueOrigin;
  weight: number;
  reviewedAt: Date | null;
  embedded: boolean;
  techniqueId: string;
  techniqueName: string;
  techniqueSlug: string;
  /** Times this cue won the max-over-cues for its technique on some decision —
   * including decisions where nothing was offered. That is the honest
   * denominator: a cue that keeps winning on turns the policy judged not worth
   * acting on is attracting attention it cannot convert. */
  matches: number;
  /** Of those, how many were the arm actually offered and started. */
  starts: number;
  /** `starts / matches`, or null with no matches — which is different from 0
   * and must render differently: a cue nobody has been shown yet is untested,
   * not failing. */
  startRate: number | null;
};

/**
 * Every cue with its match and start counts over the window.
 *
 * This is the view that makes the catalogue improvable on evidence. A cue with
 * many matches and no starts is attracting the wrong traffic and can be deleted
 * on the numbers rather than on taste — which is the whole reason
 * `DecisionCandidate.matchedCueId` exists.
 *
 * The window is applied inside the join, not in a WHERE: a cue with no matches
 * in the period still has to appear, with zeroes, or the table silently becomes
 * "cues that happened to get traffic" and the untested ones — the ones most
 * worth seeing — vanish.
 */
export async function getCuePerformance(from: Date, to: Date): Promise<CuePerformanceRow[]> {
  const rows = await prisma.$queryRaw<
    {
      id: string;
      text: string;
      kind: CueKind;
      origin: CueOrigin;
      weight: number;
      reviewedAt: Date | null;
      embedded: boolean;
      techniqueId: string;
      techniqueName: string;
      techniqueSlug: string;
      matches: bigint;
      starts: bigint;
    }[]
  >(Prisma.sql`
    SELECT c.id, c.text, c.kind, c.origin, c.weight, c."reviewedAt",
           (c.embedding IS NOT NULL) AS embedded,
           t.id AS "techniqueId", t.name AS "techniqueName", t.slug AS "techniqueSlug",
           COUNT(dc."decisionPointId") AS matches,
           COUNT(*) FILTER (WHERE dc."wasChosen") AS starts
    FROM technique_cue c
    JOIN technique t ON t.id = c."techniqueId"
    LEFT JOIN decision_candidate dc ON dc."matchedCueId" = c.id
    LEFT JOIN decision_point dp
           ON dp.id = dc."decisionPointId" AND dp."createdAt" >= ${from} AND dp."createdAt" <= ${to}
    GROUP BY c.id, t.id
    ORDER BY matches DESC, t.name ASC, c.kind ASC
  `);

  return rows.map((row) => {
    const matches = Number(row.matches);
    const starts = Number(row.starts);
    return {
      ...row,
      weight: Number(row.weight),
      matches,
      starts,
      startRate: matches > 0 ? starts / matches : null,
    };
  });
}

/** Cues awaiting review — the `/admin/cues` queue. Only `llm_drafted` rows are
 * ever held out of live search, so only they can be "awaiting" anything;
 * seeded and admin-authored cues are reviewed by construction. */
export async function listUnreviewedCues() {
  return prisma.techniqueCue.findMany({
    where: { origin: "llm_drafted", reviewedAt: null },
    select: {
      id: true,
      text: true,
      kind: true,
      weight: true,
      createdAt: true,
      technique: { select: { id: true, name: true, slug: true } },
    },
    orderBy: [{ technique: { name: "asc" } }, { kind: "asc" }, { createdAt: "asc" }],
  });
}

// ─── The decision layer ──────────────────────────────────────────────────────

export type DecisionMetrics = {
  /** Every turn that reached the decision layer. The denominator without which
   * no rate below means anything — and the thing the telemetry this replaces
   * could not provide for the arms it never took. */
  evaluated: number;
  /** Turns that were eligible for a decision at all. */
  available: number;
  /** Why the rest were not, most common first. A quiet stretch has to be
   * explainable, and "the day's budget was spent" and "we were in a session"
   * call for completely different responses. */
  unavailable: { reason: string; count: number }[];
  /** What was chosen, across available turns. */
  byAction: { action: DecisionAction; count: number }[];
  /** Turns where something was actually put on screen. */
  offered: number;
  /** Turns where the appropriateness check blocked a drawn offer. A high rate
   * here is a cost, not a saving: the check is a paid call, and every veto
   * spent a slot from the day's budget. */
  vetoed: number;
  /** Turns where the drawn arm was not the highest-scoring one. This is the
   * exploration rate, and it is the number to look at first — if it collapses
   * to zero the system has stopped learning, whatever else looks healthy. */
  explored: number;
  /** Mean probability the policy gave the arm it drew, on turns it offered. */
  avgPropensityOffered: number | null;
  /** Distribution of drawn-arm probabilities in ten buckets. Mass piling up
   * against the clip bounds means the policy is more certain than the guardrails
   * allow it to act on. */
  propensityHistogram: { bucket: number; count: number }[];
  /** Decisions whose outcome window has closed and been scored. */
  maturedRewards: number;
  /** Mean reward per action, over matured rows.
   *
   * The comparison the whole design exists to make: what a turn earned when
   * something was offered, against what it earned when nothing was. A
   * conversion rate cannot express the second column at all. */
  rewardByAction: { action: DecisionAction; count: number; meanReward: number | null }[];
  /** Policy versions that appear in the window. More than one means any single
   * rate above is mixing two regimes. */
  policyVersions: string[];
  perDay: DailyCount[];
};

export async function getDecisionMetrics(from: Date, to: Date): Promise<DecisionMetrics> {
  const window = { createdAt: { gte: from, lte: to } };

  const [
    evaluated,
    available,
    unavailable,
    byAction,
    vetoed,
    explored,
    propensity,
    matured,
    rewardRows,
    versions,
    histogram,
    perDay,
  ] = await Promise.all([
    prisma.decisionPoint.count({ where: window }),
    prisma.decisionPoint.count({ where: { ...window, available: true } }),
    prisma.decisionPoint.groupBy({
      by: ["unavailableReason"],
      where: { ...window, available: false },
      _count: { _all: true },
    }),
    prisma.decisionPoint.groupBy({
      by: ["action"],
      where: { ...window, available: true },
      _count: { _all: true },
    }),
    prisma.decisionPoint.count({ where: { ...window, vetoed: true } }),
    prisma.decisionPoint.count({ where: { ...window, explored: true } }),
    prisma.decisionPoint.aggregate({
      where: { ...window, action: { not: "none" } },
      _avg: { propensity: true },
    }),
    prisma.decisionPoint.count({ where: { ...window, rewardStatus: "mature" } }),
    prisma.decisionPoint.groupBy({
      by: ["action"],
      where: { ...window, rewardStatus: "mature" },
      _count: { _all: true },
      _avg: { reward: true },
    }),
    prisma.decisionPoint.findMany({
      where: { ...window, policyVersionId: { not: null } },
      distinct: ["policyVersionId"],
      select: { policyVersionId: true },
    }),
    // Ten buckets over (0, 1). `width_bucket` rather than a CASE ladder: the
    // bucket count is then one number to change, and the empty buckets are
    // simply absent rather than silently miscounted.
    prisma.$queryRaw<{ bucket: number; count: bigint }[]>(Prisma.sql`
      SELECT width_bucket("propensity", 0, 1, 10) AS bucket, COUNT(*) AS count
      FROM decision_point
      WHERE "propensity" IS NOT NULL
        AND "createdAt" >= ${from} AND "createdAt" <= ${to}
      GROUP BY bucket
      ORDER BY bucket ASC
    `),
    countPerDay(
      Prisma.sql`decision_point`,
      Prisma.sql`"createdAt" >= ${from} AND "createdAt" <= ${to}`,
      from,
      to,
    ),
  ]);

  const actionCounts = new Map(byAction.map((row) => [row.action, row._count._all]));
  const offered =
    (actionCounts.get("offer_technique") ?? 0) + (actionCounts.get("offer_generic") ?? 0);

  return {
    evaluated,
    available,
    unavailable: unavailable
      .map((row) => ({ reason: row.unavailableReason ?? "unknown", count: row._count._all }))
      .sort((a, b) => b.count - a.count),
    byAction: byAction
      .map((row) => ({ action: row.action, count: row._count._all }))
      .sort((a, b) => b.count - a.count),
    offered,
    vetoed,
    explored,
    avgPropensityOffered: propensity._avg.propensity,
    propensityHistogram: histogram.map((row) => ({
      bucket: Number(row.bucket),
      count: Number(row.count),
    })),
    maturedRewards: matured,
    rewardByAction: rewardRows
      .map((row) => ({
        action: row.action,
        count: row._count._all,
        meanReward: row._avg.reward,
      }))
      .sort((a, b) => b.count - a.count),
    policyVersions: versions
      .map((row) => row.policyVersionId)
      .filter((id): id is string => id !== null),
    perDay,
  };
}

// ─── Offers ──────────────────────────────────────────────────────────────────

export type OfferMetrics = {
  total: number;
  byOutcome: { outcome: OfferOutcome; count: number }[];
  /** `started` + `started_generic` — a general session is a real acceptance. */
  started: number;
  /** Over *resolved* offers only. A pending offer is one nobody has answered
   * yet, and counting it as a failure makes every rate wrong in the pessimistic
   * direction while the sweep that resolves it is what makes them wrong in the
   * flattering direction if it stops running. */
  conversionRate: number | null;
  /** Offers made with nothing matched — the general-session card alone. */
  zeroResult: number;
  zeroResultRate: number | null;
  avgTopScore: number | null;
  perDay: DailyCount[];
};

export async function getOfferMetrics(from: Date, to: Date): Promise<OfferMetrics> {
  const window = { createdAt: { gte: from, lte: to } };

  const [total, byOutcome, zeroResult, scores, perDay] = await Promise.all([
    prisma.interventionOffer.count({ where: window }),
    prisma.interventionOffer.groupBy({
      by: ["outcome"],
      where: window,
      _count: { _all: true },
    }),
    // The candidate count lives on the decision, not the offer — one fact, one
    // place — so this reads through the relation.
    prisma.interventionOffer.count({
      where: { ...window, decisionPoint: { candidateCount: 0 } },
    }),
    prisma.decisionPoint.aggregate({
      where: { ...window, offer: { isNot: null } },
      _avg: { topScore: true },
    }),
    countPerDay(
      Prisma.sql`intervention_offer`,
      Prisma.sql`"createdAt" >= ${from} AND "createdAt" <= ${to}`,
      from,
      to,
    ),
  ]);

  const counts = new Map(byOutcome.map((row) => [row.outcome, row._count._all]));
  const started = (counts.get("started") ?? 0) + (counts.get("started_generic") ?? 0);
  const resolved = total - (counts.get("pending") ?? 0);

  return {
    total,
    byOutcome: byOutcome
      .map((row) => ({ outcome: row.outcome, count: row._count._all }))
      .sort((a, b) => b.count - a.count),
    started,
    conversionRate: resolved > 0 ? started / resolved : null,
    zeroResult,
    zeroResultRate: total > 0 ? zeroResult / total : null,
    avgTopScore: scores._avg.topScore,
    perDay,
  };
}

// ─── Misses ──────────────────────────────────────────────────────────────────

export type MissCluster = {
  techniqueId: string;
  techniqueName: string;
  techniqueSlug: string;
  /** Near-miss offers whose query landed closest to this technique. */
  misses: number;
  avgScore: number | null;
};

/**
 * Groups near-miss searches by the technique they came closest to.
 *
 * This is what the stored query embedding is *for*, and the reason it's worth
 * keeping at all (see docs/decisions/technique-offer-privacy.md). A raw
 * zero-result rate says only that the catalogue failed; this says which
 * technique the failures were reaching toward — so the answer becomes "write
 * these cues" or "this technique is missing" rather than a number that goes up.
 *
 * Only offers still holding an embedding are considered: the retention cron
 * nulls it after 30 days, so this view is intentionally recent-only. That also
 * bounds it to turns where something was offered — the embedding is stored only
 * then, which is a deliberate limit on how much of what people type is kept at
 * all (see the privacy record).
 *
 * `CROSS JOIN LATERAL` for the nearest cue rather than a window function: the
 * per-offer KNN is what we want, and at a few hundred cue vectors an exact scan
 * per offer is cheap.
 */
export async function getMissClusters(
  from: Date,
  to: Date,
  minMatchSimilarity: number,
  limit = 10,
): Promise<MissCluster[]> {
  const rows = await prisma.$queryRaw<
    { techniqueId: string; techniqueName: string; techniqueSlug: string; misses: bigint; avgScore: number | null }[]
  >(Prisma.sql`
    SELECT t.id AS "techniqueId", t.name AS "techniqueName", t.slug AS "techniqueSlug",
           COUNT(*) AS misses,
           AVG(nearest.score) AS "avgScore"
    FROM intervention_offer o
    JOIN decision_point dp ON dp.id = o."decisionPointId"
    CROSS JOIN LATERAL (
      SELECT c."techniqueId", 1 - (c.embedding <=> o."queryEmbedding") AS score
      FROM technique_cue c
      WHERE c.embedding IS NOT NULL
      ORDER BY c.embedding <=> o."queryEmbedding"
      LIMIT 1
    ) nearest
    JOIN technique t ON t.id = nearest."techniqueId"
    WHERE o."queryEmbedding" IS NOT NULL
      AND o."createdAt" >= ${from} AND o."createdAt" <= ${to}
      AND (dp."topScore" IS NULL OR dp."topScore" < ${minMatchSimilarity})
    GROUP BY t.id
    ORDER BY misses DESC
    LIMIT ${limit}
  `);

  return rows.map((row) => ({ ...row, misses: Number(row.misses) }));
}
