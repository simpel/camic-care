import { Prisma, prisma } from "../index";
import type { CueKind, CueOrigin, OfferOutcome } from "../index";
import { countPerDay, type DailyCount } from "./admin-usage-metrics";

/**
 * Aggregations behind `/admin/cues` and `/admin/suggestions`.
 *
 * Two questions, deliberately separated because they have different answers and
 * different fixes:
 *
 * - **Is the threshold right?** `SuggestionGateEvent` — how often the gate is
 *   evaluated, how often it clears, what the classifier costs, whether the model
 *   complies. Tuned at `/admin/suggestions`.
 * - **Is the catalogue right?** `TechniqueOffer` + `TechniqueOfferCandidate` —
 *   what got offered, from which cue, and whether anyone took it. Fixed by
 *   writing or deleting cues at `/admin/cues`.
 *
 * Conflating them is how the old setup went blind: `TechniqueSearchEvent`
 * recorded a miss rate with no way to ask what missed.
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
  /** Times this cue won the max-over-cues for a technique on some offer. */
  matches: number;
  /** Of those, how many were the candidate the person actually started. */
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
 * `TechniqueOfferCandidate.matchedCueId` exists.
 *
 * The window is applied inside the join, not in a WHERE: a cue with no offers in
 * the period still has to appear, with zeroes, or the table silently becomes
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
           COUNT(oc."offerId") AS matches,
           COUNT(*) FILTER (WHERE oc."wasChosen") AS starts
    FROM technique_cue c
    JOIN technique t ON t.id = c."techniqueId"
    LEFT JOIN technique_offer_candidate oc ON oc."matchedCueId" = c.id
    LEFT JOIN technique_offer o
           ON o.id = oc."offerId" AND o."createdAt" >= ${from} AND o."createdAt" <= ${to}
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

// ─── Suggestion gate ─────────────────────────────────────────────────────────

export type GateMetrics = {
  /** Turns the gate was evaluated on at all. The denominator that
   * `SuggestionSignalEvent` never had, and without which no fire rate means
   * anything. */
  evaluated: number;
  /** Turns where the deterministic gate cleared and the classifier ran. */
  classifierRan: number;
  /** Of those, how many the classifier judged worth an offer. */
  classifierAgreed: number;
  /** Turns where the directive fired and the model actually searched. */
  complied: number;
  /** Turns where it searched and the catalogue had nothing. */
  searchedButNoMatch: number;
  /** Why no offer was made despite the gate clearing. */
  suppressed: { reason: string; count: number }[];
  /** Mean fraction of a window's measured turns that reached the proximity bar. */
  avgPersistence: number | null;
  /** Mean best-in-window cue proximity, over turns that have one. Null for the
   * whole window when every row predates the semantic gate — those turns were
   * scored against a word list and never had a proximity, so they are excluded
   * rather than counted as zero. */
  avgPeakProximity: number | null;
  /** How many evaluated turns actually carry a proximity. Alongside
   * `evaluated`, this is what shows whether an average is drawn from the whole
   * window or only its recent, semantically-gated tail. */
  measured: number;
  /** Policy versions seen in the window — more than one means the threshold
   * changed mid-window and any single rate over it is mixing two regimes. */
  policyVersions: number[];
  perDay: DailyCount[];
};

export async function getGateMetrics(from: Date, to: Date): Promise<GateMetrics> {
  const window = { createdAt: { gte: from, lte: to } };

  const [totals, suppressed, averages, versions, perDay] = await Promise.all([
    prisma.suggestionGateEvent.aggregate({
      where: window,
      _count: { _all: true },
    }),
    prisma.suggestionGateEvent.groupBy({
      by: ["suppressedReason"],
      where: { ...window, suppressedReason: { not: null } },
      _count: { _all: true },
    }),
    prisma.suggestionGateEvent.aggregate({
      where: window,
      _avg: { persistence: true, peakProximity: true },
    }),
    prisma.suggestionGateEvent.findMany({
      where: window,
      select: { policyVersion: true },
      distinct: ["policyVersion"],
      orderBy: { policyVersion: "asc" },
    }),
    countPerDay(Prisma.sql`suggestion_gate_event`, Prisma.sql`"createdAt" >= ${from} AND "createdAt" <= ${to}`, from, to),
  ]);

  // Three boolean counts in one pass rather than three `count()` round-trips.
  const [flags] = await prisma.$queryRaw<
    {
      classifier_ran: bigint;
      classifier_agreed: bigint;
      complied: bigint;
      no_match: bigint;
      measured: bigint;
    }[]
  >(Prisma.sql`
    SELECT COUNT(*) FILTER (WHERE "classifierRan") AS classifier_ran,
           COUNT(*) FILTER (WHERE "classifierVerdict") AS classifier_agreed,
           COUNT(*) FILTER (WHERE complied) AS complied,
           COUNT(*) FILTER (WHERE "searchedButNoMatch") AS no_match,
           COUNT(*) FILTER (WHERE "peakProximity" IS NOT NULL) AS measured
    FROM suggestion_gate_event
    WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
  `);

  return {
    evaluated: totals._count._all,
    classifierRan: Number(flags?.classifier_ran ?? 0),
    classifierAgreed: Number(flags?.classifier_agreed ?? 0),
    complied: Number(flags?.complied ?? 0),
    searchedButNoMatch: Number(flags?.no_match ?? 0),
    suppressed: suppressed
      .map((row) => ({ reason: row.suppressedReason ?? "unknown", count: row._count._all }))
      .sort((a, b) => b.count - a.count),
    avgPersistence: averages._avg?.persistence ?? null,
    avgPeakProximity: averages._avg?.peakProximity ?? null,
    measured: Number(flags?.measured ?? 0),
    policyVersions: versions.map((row) => row.policyVersion),
    perDay,
  };
}

// ─── Offers ──────────────────────────────────────────────────────────────────

export type OfferMetrics = {
  total: number;
  proactive: number;
  requested: number;
  byOutcome: { outcome: OfferOutcome; count: number }[];
  /** `started` + `started_generic`. */
  started: number;
  /** Started over resolved, where resolved excludes `pending`. Pending offers
   * are swept to `ignored` after a week (`/api/cron/offer-retention`), so
   * counting them in the denominator would flatter the rate for exactly as long
   * as they sit unresolved. */
  conversionRate: number | null;
  /** Offers whose search returned nothing at all — the strongest content-gap
   * signal in the table. */
  zeroResult: number;
  zeroResultRate: number | null;
  avgTopScore: number | null;
  perDay: DailyCount[];
};

export async function getOfferMetrics(from: Date, to: Date): Promise<OfferMetrics> {
  const window = { createdAt: { gte: from, lte: to } };

  const [total, proactive, byOutcome, zeroResult, scores, perDay] = await Promise.all([
    prisma.techniqueOffer.count({ where: window }),
    prisma.techniqueOffer.count({ where: { ...window, proactive: true } }),
    prisma.techniqueOffer.groupBy({
      by: ["outcome"],
      where: window,
      _count: { _all: true },
    }),
    prisma.techniqueOffer.count({ where: { ...window, candidateCount: 0 } }),
    prisma.techniqueOffer.aggregate({ where: window, _avg: { topScore: true } }),
    countPerDay(Prisma.sql`technique_offer`, Prisma.sql`"createdAt" >= ${from} AND "createdAt" <= ${to}`, from, to),
  ]);

  const counts = new Map(byOutcome.map((row) => [row.outcome, row._count._all]));
  const started = (counts.get("started") ?? 0) + (counts.get("started_generic") ?? 0);
  const resolved = total - (counts.get("pending") ?? 0);

  return {
    total,
    proactive,
    requested: total - proactive,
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
 * nulls it after 30 days, so this view is intentionally recent-only.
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
    FROM technique_offer o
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
      AND (o."topScore" IS NULL OR o."topScore" < ${minMatchSimilarity})
    GROUP BY t.id
    ORDER BY misses DESC
    LIMIT ${limit}
  `);

  return rows.map((row) => ({ ...row, misses: Number(row.misses) }));
}
