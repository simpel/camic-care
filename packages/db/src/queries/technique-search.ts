import { Prisma, prisma } from "../index";
import type { ProactiveTier, RelationKind, TechniqueEffort } from "../index";

/**
 * Semantic search over the technique catalogue, scored **max-over-cues**.
 *
 * Each `TechniqueCue` carries its own vector (see `@repo/ai`'s
 * technique-embedding module), and a technique's score is the best score any
 * one of its cues achieves. That replaces one centroid vector per technique
 * over `name + description + triggerExamples`, which was close to none of its
 * parts: averaging clinical copy with colloquial utterances lands between two
 * registers and near neither.
 *
 * Prisma has no native vector scalar (`TechniqueCue.embedding` is
 * `Unsupported("vector(1536)")`), so both the cast and the distance operator
 * are raw SQL — `<=>` is pgvector's cosine-distance operator. No approximate
 * index backs this: a few hundred cue vectors is a size where a plain
 * sequential exact-KNN scan is both exact and fast.
 *
 * **When that stops being true.** An `hnsw`/`ivfflat` index is not free: it
 * trades exactness for speed, and below roughly a few thousand vectors the
 * planner's own sequential scan beats it outright — building one at today's
 * ~330 cues would make this slower *and* approximate. The crossover is in the
 * **low thousands** of eligible cue vectors; pgvector's own guidance puts
 * `ivfflat`'s useful floor at about a thousand rows per list, and an `hnsw`
 * build only starts paying for its index-maintenance cost around there too.
 * So: revisit at ~2,000 cues, not before. The number to watch is
 * `SuggestionGateEvent.probeMs` — `bestCueProximity` below scans the same rows
 * this search does, on every main-thread turn, so its measured wall clock is
 * the earliest warning that the catalogue has outgrown an exact scan.
 */

/** Filters and knobs that come from `SuggestionPolicy` rather than the caller,
 * so the threshold stays tunable from `/admin/suggestions` without a deploy.
 * Passed in rather than read here, keeping this module pure data access. */
export type TechniqueSearchPolicy = {
  minMatchSimilarity: number;
  maxResults: number;
  proactiveTierFloor: ProactiveTier;
  useUnreviewedCues: boolean;
};

export type SearchTechniquesInput = {
  /** Pre-computed embedding of the caller's query text (see
   * `@repo/ai/technique-embedding`'s `embedQuery`) — this stays a pure,
   * LLM-free data-access read, consistent with the rest of this package, so
   * embedding the query is the caller's job. Omit to browse by
   * `area`/`school`/facets alone with no ranking. */
  queryEmbedding?: number[];
  area?: string;
  school?: string;
  policy: TechniqueSearchPolicy;

  /** Whether this search was produced by the suggestion gate rather than an
   * explicit ask. Proactive searches are restricted to
   * `policy.proactiveTierFloor`, which is the whole mechanism keeping a low
   * gate threshold safe: firing on thin signal means a vague query, and a
   * vague query is exactly when trauma-processing work must not surface. */
  proactive: boolean;
  /** Overrides the tier restriction for a proactive search. Only set when the
   * person has explicitly named or asked for that kind of work — recorded on
   * the offer so its use is auditable rather than invisible. */
  includeAllTiers?: boolean;

  /** Hard upper bound on `durationMinutesMin`. A stated factual constraint
   * ("five minutes before a meeting"), so it filters rather than re-ranks. */
  maxMinutes?: number;
  /** The person's approximate distress, 0-10. **Soft**: applied as a score
   * penalty after ranking, never a filter, because this is the model's read of
   * a conversation and it can be wrong. */
  intensity?: number;

  /** Techniques to keep out of this search entirely — the re-offer cooldown
   * (`recentlyDeclinedTechniqueIds`, `SuggestionPolicy.reofferCooldownDays`).
   *
   * A **hard** filter rather than a penalty: the point is that someone who
   * ignored or dismissed a technique this week shouldn't be shown it again
   * unprompted, and a re-rank would still surface it whenever nothing else
   * scored. Only ever populated for a proactive search (`execute.ts`) — if
   * someone explicitly asks for the very technique they ignored last week,
   * they must still find it.
   *
   * An empty array is the normal case and means "exclude nothing"; it is
   * skipped rather than emitted, since an empty `IN`/`ANY` list is a SQL
   * hazard rather than a no-op. */
  excludeTechniqueIds?: string[];
};

type TechniqueSearchRow = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  bestForSummary: string | null;
  differentiator: string | null;
  area: string;
  school: string;
  effort: TechniqueEffort;
  proactiveTier: ProactiveTier;
  durationMinutesMin: number;
  durationMinutesMax: number;
  intensityMin: number;
  intensityMax: number;
  imageUrl: string | null;
  score: number | null;
  matchedCueId: string | null;
};

export type TechniqueAlternative = {
  slug: string;
  name: string;
  kind: RelationKind;
  note: string | null;
};

export type TechniqueSearchResult = TechniqueSearchRow & {
  /** Where to go if this one doesn't fit — from `TechniqueRelation`. Lets a
   * result carry "if this is too much, try X" so the model picks the right rung
   * of a ladder instead of trusting rank 1. */
  alternatives: TechniqueAlternative[];
};

/** How far outside a technique's intensity band the estimate has to fall before
 * the penalty is at full strength, and how large that penalty can get.
 *
 * Kept small on purpose. The band is a genuine signal — TIPP at 8-10 really is
 * a different thing from values work at 0-4 — but the number being compared
 * against it is inferred from conversation, so this may only ever reorder
 * near-ties, never overturn a clear textual match. */
const INTENSITY_PENALTY_SPAN = 4;
const MAX_INTENSITY_PENALTY = 0.08;

/** What `intensityPenalty` needs from a row — narrowed rather than the full
 * (unexported) `TechniqueSearchRow` so the pure scoring math stays testable
 * without constructing an entire search result. */
export type IntensityBand = Pick<TechniqueSearchRow, "intensityMin" | "intensityMax">;

export function intensityPenalty(row: IntensityBand, intensity: number): number {
  const distance =
    intensity < row.intensityMin
      ? row.intensityMin - intensity
      : intensity > row.intensityMax
        ? intensity - row.intensityMax
        : 0;
  if (distance === 0) return 0;
  return Math.min(distance / INTENSITY_PENALTY_SPAN, 1) * MAX_INTENSITY_PENALTY;
}

/** Tiers a search may return. A proactive search sees only up to the policy's
 * floor; an explicit ask, or an explicit `includeAllTiers`, sees everything.
 *
 * Ordered least-to-most restricted, so "up to the floor" is a prefix. */
const TIER_ORDER: ProactiveTier[] = ["freely", "with_context", "on_request_only"];

export function allowedTiers(input: {
  proactive: boolean;
  includeAllTiers?: boolean;
  policy: Pick<TechniqueSearchPolicy, "proactiveTierFloor">;
}): ProactiveTier[] {
  if (!input.proactive || input.includeAllTiers) return TIER_ORDER;
  const floorIndex = TIER_ORDER.indexOf(input.policy.proactiveTierFloor);
  return TIER_ORDER.slice(0, floorIndex + 1);
}

/** Which cues are eligible for live matching.
 *
 * An `llm_drafted` cue counts only once reviewed, so an unreviewed draft can
 * never make matching worse than it already is — the floor stays "at least as
 * good as today". Seeded and admin-authored cues are reviewed by construction.
 * `policy.useUnreviewedCues` is the escape hatch for when review falls behind. */
function cueGate(policy: TechniqueSearchPolicy): Prisma.Sql {
  if (policy.useUnreviewedCues) return Prisma.sql`c.embedding IS NOT NULL`;
  return Prisma.sql`c.embedding IS NOT NULL AND (c.origin <> 'llm_drafted' OR c."reviewedAt" IS NOT NULL)`;
}

/** What the suggestion gate needs from the catalogue: how near this text comes
 * to *anything* in it, and nothing else.
 *
 * The gate's question used to be answered by a list of affect words. This asks
 * it of the same cue vectors that answer the search itself, which is why it
 * cannot go blind to a phrasing nobody enumerated — and why writing a cue
 * improves the gate and the ranking together instead of only the ranking.
 *
 * Deliberately shares `cueGate` and `allowedTiers` with `searchTechniques`
 * rather than scoring every cue in the table. A proactive gate that cleared on
 * an `on_request_only` cue would spend a classifier call and then run a search
 * that filters that very technique out — clearing the gate on evidence the
 * offer is not allowed to use. The probe therefore sees exactly what the
 * following search will see.
 *
 * Returns null when no eligible cue exists at all (an unembedded catalogue),
 * which callers must treat as "no signal" rather than as a zero score.
 */
export async function bestCueProximity(input: {
  queryEmbedding: number[];
  policy: TechniqueSearchPolicy;
  /** Matches `searchTechniques`' meaning — a proactive probe is held to the
   * tier floor, so the gate and the search agree about what is reachable. */
  proactive: boolean;
  includeAllTiers?: boolean;
}): Promise<number | null> {
  const vector = `[${input.queryEmbedding.join(",")}]`;

  const [row] = await prisma.$queryRaw<{ score: number | null }[]>(Prisma.sql`
    SELECT MAX((1 - (c.embedding <=> ${vector}::vector)) * c.weight) AS score
    FROM technique_cue c
    JOIN technique t ON t.id = c."techniqueId"
    WHERE ${cueGate(input.policy)}
      AND t."proactiveTier" = ANY(${allowedTiers(input)}::"ProactiveTier"[])
  `);

  return row?.score ?? null;
}

async function attachAlternatives(
  rows: TechniqueSearchRow[],
): Promise<TechniqueSearchResult[]> {
  if (rows.length === 0) return [];

  const relations = await prisma.techniqueRelation.findMany({
    where: {
      fromId: { in: rows.map((r) => r.id) },
      // `follows` and `prerequisite_of` describe sequencing rather than "try
      // this instead", so they'd be misleading on a card offering a choice now.
      kind: { in: ["alternative_to", "de_escalates_to", "escalates_to"] },
    },
    select: { fromId: true, kind: true, note: true, to: { select: { slug: true, name: true } } },
  });

  const byFrom = new Map<string, TechniqueAlternative[]>();
  for (const relation of relations) {
    const list = byFrom.get(relation.fromId) ?? [];
    list.push({
      slug: relation.to.slug,
      name: relation.to.name,
      kind: relation.kind,
      note: relation.note,
    });
    byFrom.set(relation.fromId, list);
  }

  return rows.map((row) => ({ ...row, alternatives: byFrom.get(row.id) ?? [] }));
}

// Built lazily inside a function rather than assigned at module scope. A
// top-level `Prisma.sql` runs on import, which makes this module impossible to
// load under a partial mock of `@repo/db` — `packages/ai/src/models.test.ts`
// mocks that module with just `prisma`, and reaches this file transitively, so a
// module-level call broke a test that has nothing to do with technique search.
// Deferring it also keeps the cost off the import path.
function selectColumns(): Prisma.Sql {
  return Prisma.sql`
    t.id, t.slug, t.name, t.tagline, t.description, t."bestForSummary", t.differentiator,
    a.name AS area, s.name AS school,
    t.effort, t."proactiveTier",
    t."durationMinutesMin", t."durationMinutesMax", t."intensityMin", t."intensityMax",
    ti.url AS "imageUrl"
  `;
}

// LEFT JOIN, not a second query: the chat card falls back to a hardcoded stock
// photo whenever the tool output has no imageUrl, and nothing ever populated it,
// so every technique card in chat has been showing a generic image. One join
// fixes that for both chat surfaces at once.
function joins(): Prisma.Sql {
  return Prisma.sql`
    JOIN area a ON a.id = t."areaId"
    JOIN school s ON s.id = t."schoolId"
    LEFT JOIN technique_image ti ON ti.slug = t.slug
  `;
}

export async function searchTechniques(
  input: SearchTechniquesInput,
): Promise<TechniqueSearchResult[]> {
  const { policy } = input;

  const filters: Prisma.Sql[] = [
    Prisma.sql`t."proactiveTier" = ANY(${allowedTiers(input)}::"ProactiveTier"[])`,
  ];
  if (input.area) filters.push(Prisma.sql`a.name ILIKE ${input.area}`);
  if (input.school) filters.push(Prisma.sql`s.name ILIKE ${input.school}`);
  // Compared against the *lower* bound: a technique whose shortest honest run
  // exceeds the time available doesn't fit, however wide its range.
  if (input.maxMinutes !== undefined) {
    filters.push(Prisma.sql`t."durationMinutesMin" <= ${input.maxMinutes}`);
  }
  // Built into the shared `filters` list on purpose, so the cooldown applies to
  // the unranked browse below as much as to the ranked search — a filter that
  // held on one branch and not the other would be a cooldown that leaks
  // whenever the model searches by area alone.
  //
  // Guarded on length rather than passed through empty: `<> ALL('{}')` is
  // harmless in Postgres, but an empty exclusion list is the overwhelmingly
  // common case and emitting a predicate that can never exclude anything only
  // costs the planner work and makes the logged SQL harder to read.
  if (input.excludeTechniqueIds && input.excludeTechniqueIds.length > 0) {
    filters.push(Prisma.sql`t.id <> ALL(${input.excludeTechniqueIds}::text[])`);
  }

  // Unranked browse: no query, so there is nothing to score and the facet
  // filters are the whole of it.
  if (!input.queryEmbedding) {
    const rows = await prisma.$queryRaw<TechniqueSearchRow[]>(Prisma.sql`
      SELECT ${selectColumns()}, NULL::float AS score, NULL::text AS "matchedCueId"
      FROM technique t
      ${joins()}
      WHERE ${Prisma.join(filters, " AND ")}
      ORDER BY t.name ASC
      LIMIT ${policy.maxResults}
    `);
    return attachAlternatives(rows);
  }

  const vector = `[${input.queryEmbedding.join(",")}]`;

  // `best` reduces each technique's cues to its single strongest match, and
  // carries that cue's id out with it. The id is the point: recording which cue
  // won on `TechniqueOfferCandidate.matchedCueId` is what later makes "this cue
  // gets matched constantly and never converts" an answerable question, and so
  // makes the catalogue improvable on evidence rather than on taste.
  //
  // `array_agg(...)[1]` rather than a window function or DISTINCT ON: it reads
  // as the same aggregate as the MAX beside it, over the same ordering.
  const rows = await prisma.$queryRaw<TechniqueSearchRow[]>(Prisma.sql`
    WITH best AS (
      SELECT c."techniqueId" AS technique_id,
             MAX((1 - (c.embedding <=> ${vector}::vector)) * c.weight) AS score,
             (array_agg(c.id ORDER BY (1 - (c.embedding <=> ${vector}::vector)) * c.weight DESC))[1] AS cue_id
      FROM technique_cue c
      WHERE ${cueGate(policy)}
      GROUP BY c."techniqueId"
    )
    SELECT ${selectColumns()}, best.score, best.cue_id AS "matchedCueId"
    FROM best
    JOIN technique t ON t.id = best.technique_id
    ${joins()}
    WHERE ${Prisma.join(filters, " AND ")}
      AND best.score >= ${policy.minMatchSimilarity}
    ORDER BY best.score DESC
    LIMIT ${policy.maxResults}
  `);

  if (input.intensity === undefined) return attachAlternatives(rows);

  // The intensity penalty is applied here rather than in SQL so it can only
  // reorder what the query already judged a real match. Folding it into the
  // ranking expression would let it push a technique across
  // `minMatchSimilarity`, turning a soft signal into a filter.
  const intensity = input.intensity;
  const reranked = [...rows]
    .map((row) => ({ row, adjusted: (row.score ?? 0) - intensityPenalty(row, intensity) }))
    .sort((a, b) => b.adjusted - a.adjusted)
    .map(({ row }) => row);

  return attachAlternatives(reranked);
}
