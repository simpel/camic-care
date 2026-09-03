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
 * So: revisit at ~2,000 cues, not before. The number to watch is the wall
 * clock of `retrieveCandidates`, which runs on every main-thread turn, since
 * that is the earliest warning that the catalogue has outgrown an exact scan.
 *
 * **One scan, two answers.** `retrieveCandidates` returns both the ranked
 * candidates and, per state family, how near the turn came to *anything* in the
 * eligible index. Those used to be two queries — a proximity probe and a search
 * — kept consistent by sharing `cueGate` and `allowedTiers` by hand, with a
 * comment explaining that letting them drift would mean clearing a gate on
 * evidence the following search then filtered out. They are now the same
 * statement over the same rows, so that class of drift is not something anyone
 * has to remember: it cannot be expressed.
 */

/** Config the caller supplies rather than this module reading it, keeping this
 * layer pure data access.
 *
 * Deliberately spans two rows, because the two halves are owned differently.
 * `minMatchSimilarity`/`maxResults`/`useUnreviewedCues` are `RetrievalConfig` —
 * retrieval quality, measurable against a labelled eval set and auto-tuned
 * nightly. `proactiveTierFloor` is `PolicyConfig` — a safety ceiling with no
 * numeric optimum, which nothing learned is allowed to widen. A search needs
 * both, so the caller assembles them; that they arrive together here does not
 * make them the same kind of decision. */
export type TechniqueSearchPolicy = {
  minMatchSimilarity: number;
  maxResults: number;
  proactiveTierFloor: ProactiveTier;
  useUnreviewedCues: boolean;
};

/**
 * Assembles the search config from the two rows that own its halves.
 *
 * Every caller that runs a catalogue search needs both — the retrieval bar and
 * the safety ceiling — and each one assembling the pair itself is how the two
 * come to be read from different places. One function, so a surface cannot
 * accidentally search without a tier floor.
 */
export async function getTechniqueSearchPolicy(): Promise<TechniqueSearchPolicy> {
  const [retrieval, policy] = await Promise.all([
    prisma.retrievalConfig.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
      select: { minMatchSimilarity: true, maxResults: true, useUnreviewedCues: true },
    }),
    prisma.policyConfig.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
      select: { proactiveTierFloor: true },
    }),
  ]);
  return { ...retrieval, proactiveTierFloor: policy.proactiveTierFloor };
}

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

/** How near a turn came to each family of cue, across the whole eligible
 * index — not just the techniques that cleared the display bar.
 *
 * Two numbers rather than one, because the framework this implements
 * distinguishes a state of *vulnerability* (something is wrong now) from a
 * state of *opportunity* (a settled moment worth building on), and they call
 * for different techniques. The gate this replaced collapsed them: it took a
 * single max over an index in which every cue described distress, so the
 * techniques belonging to calm moments were unreachable unprompted no matter
 * what anyone typed.
 *
 * Null means **no measurement**, never zero. An index with no eligible cue of
 * that family — the normal state for `opportunity` until such cues are written
 * — has nothing to report, and a caller substituting 0 would be asserting
 * "maximally irrelevant" on every turn. That substitution, made once during a
 * Gateway outage, is documented in this repo as the worst bug this feature has
 * had. */
export type FamilyProximity = {
  vulnerability: number | null;
  opportunity: number | null;
};

export type RetrieveCandidatesInput = {
  /** Pre-computed embedding of the turn (see `@repo/ai/technique-embedding`'s
   * `embedQuery`) — embedding stays the caller's job so this layer makes no
   * model calls. */
  queryEmbedding: number[];
  policy: TechniqueSearchPolicy;
  /** The tier ceiling for this retrieval, from `allowedTiers`. Passed in
   * already resolved so the caller's `proactive` reasoning happens once, at
   * the point where it is a fact about the turn rather than an argument. */
  tiers: ProactiveTier[];
  area?: string;
  school?: string;
  maxMinutes?: number;
  excludeTechniqueIds?: string[];
};

export type RetrieveCandidatesResult = {
  /** Techniques that cleared `minMatchSimilarity`, best first, capped at
   * `maxResults`. Empty is an ordinary outcome, not an error. */
  candidates: TechniqueSearchResult[];
  /** Computed over every eligible cue in the allowed tiers, independent of
   * whether anything cleared the bar — so a turn we said nothing about still
   * carries a measurement of how close it came. */
  proximity: FamilyProximity;
};

/** Raw row shape of the single-row result the statement below returns. */
type RetrieveCandidatesRow = {
  vulnerabilityProximity: number | null;
  opportunityProximity: number | null;
  candidates: TechniqueSearchRow[] | null;
};

/**
 * The catalogue read behind every decision: what could be offered, and how near
 * this turn came to anything offerable.
 *
 * One statement, deliberately. The alternative — a proximity query and a search
 * query — is what this replaces, and the two had to be kept in lockstep by
 * hand: same cue gate, same tier ceiling, or the system could decide a turn was
 * worth acting on using a cue the following search would then hide. Merging
 * them removes a round trip from every main-thread turn and removes that
 * inconsistency as a *possibility* rather than as a rule someone maintains.
 *
 * The proximities are folded into the same row as the candidates instead of
 * being a second result set, because the interesting case is precisely the one
 * where the candidate list is empty: a turn that came close and matched nothing
 * is the signal that a cue needs writing. A shape that lost the proximities
 * whenever nothing cleared the bar would be blind exactly where it matters.
 */
export async function retrieveCandidates(
  input: RetrieveCandidatesInput,
): Promise<RetrieveCandidatesResult> {
  const { policy } = input;
  const vector = `[${input.queryEmbedding.join(",")}]`;

  const filters = techniqueFilters({ ...input, tiers: input.tiers });

  // `scored` computes each cue's score exactly once, which the two-query
  // version could not: its ranking repeated the distance expression inside
  // `array_agg`'s ORDER BY, so every cue's cosine distance was computed twice
  // per search.
  const [row] = await prisma.$queryRaw<RetrieveCandidatesRow[]>(Prisma.sql`
    WITH scored AS (
      SELECT c."techniqueId" AS technique_id,
             c.id AS cue_id,
             c."stateFamily" AS family,
             (1 - (c.embedding <=> ${vector}::vector)) * c.weight AS score
      FROM technique_cue c
      JOIN technique t ON t.id = c."techniqueId"
      WHERE ${cueGate(policy)}
        AND t."proactiveTier" = ANY(${input.tiers}::"ProactiveTier"[])
    ),
    family AS (
      SELECT family, MAX(score) AS score FROM scored GROUP BY family
    ),
    best AS (
      SELECT technique_id,
             MAX(score) AS score,
             (array_agg(cue_id ORDER BY score DESC))[1] AS cue_id
      FROM scored
      GROUP BY technique_id
    ),
    top AS (
      SELECT ${selectColumns()}, best.score, best.cue_id AS "matchedCueId"
      FROM best
      JOIN technique t ON t.id = best.technique_id
      ${joins()}
      WHERE ${Prisma.join(filters, " AND ")}
        AND best.score >= ${policy.minMatchSimilarity}
      ORDER BY best.score DESC
      LIMIT ${policy.maxResults}
    )
    SELECT
      (SELECT score FROM family WHERE family = 'vulnerability') AS "vulnerabilityProximity",
      (SELECT score FROM family WHERE family = 'opportunity') AS "opportunityProximity",
      (SELECT json_agg(row_to_json(top)) FROM top) AS candidates
  `);

  const rows = row?.candidates ?? [];
  return {
    candidates: await attachAlternatives(rows),
    proximity: {
      vulnerability: row?.vulnerabilityProximity ?? null,
      opportunity: row?.opportunityProximity ?? null,
    },
  };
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

/** The facet predicates every catalogue read shares, so a filter can never
 * hold on one entry point and leak on another. This was one list inside
 * `searchTechniques`; it is a function now because `retrieveCandidates` needs
 * the same set, and a cooldown that applied to the ranked search but not the
 * browse would be a cooldown that leaks whenever someone filters by area
 * alone. */
function techniqueFilters(input: {
  tiers: ProactiveTier[];
  area?: string;
  school?: string;
  maxMinutes?: number;
  excludeTechniqueIds?: string[];
}): Prisma.Sql[] {
  const filters: Prisma.Sql[] = [
    Prisma.sql`t."proactiveTier" = ANY(${input.tiers}::"ProactiveTier"[])`,
  ];
  if (input.area) filters.push(Prisma.sql`a.name ILIKE ${input.area}`);
  if (input.school) filters.push(Prisma.sql`s.name ILIKE ${input.school}`);
  // Compared against the *lower* bound: a technique whose shortest honest run
  // exceeds the time available doesn't fit, however wide its range.
  if (input.maxMinutes !== undefined) {
    filters.push(Prisma.sql`t."durationMinutesMin" <= ${input.maxMinutes}`);
  }
  // Guarded on length rather than passed through empty: `<> ALL('{}')` is
  // harmless in Postgres, but an empty exclusion list is the overwhelmingly
  // common case and emitting a predicate that can never exclude anything only
  // costs the planner work and makes the logged SQL harder to read.
  if (input.excludeTechniqueIds && input.excludeTechniqueIds.length > 0) {
    filters.push(Prisma.sql`t.id <> ALL(${input.excludeTechniqueIds}::text[])`);
  }
  return filters;
}

/**
 * Ranked or unranked catalogue search, for the surfaces a person drove: an
 * explicit `techniques_search`, the MCP connector, a /learn article's related
 * techniques, a session invite.
 *
 * A thin wrapper over `retrieveCandidates` for the ranked case rather than a
 * second query. There is one ranking in this codebase and this is not a second
 * copy of it — the only thing added here is the soft intensity re-rank, which
 * the decision layer deliberately does not use (there, intensity is a feature
 * the policy weights, so a hand-set nudge would be a second, unlearnable
 * opinion about the same signal).
 */
export async function searchTechniques(
  input: SearchTechniquesInput,
): Promise<TechniqueSearchResult[]> {
  const { policy } = input;
  const tiers = allowedTiers(input);

  // Unranked browse: no query, so there is nothing to score and the facet
  // filters are the whole of it.
  if (!input.queryEmbedding) {
    const filters = techniqueFilters({ ...input, tiers });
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

  const { candidates } = await retrieveCandidates({
    queryEmbedding: input.queryEmbedding,
    policy,
    tiers,
    area: input.area,
    school: input.school,
    maxMinutes: input.maxMinutes,
    excludeTechniqueIds: input.excludeTechniqueIds,
  });

  if (input.intensity === undefined) return candidates;

  // Applied after the query, never inside the ranking expression, so it can
  // only reorder what has already been judged a real match. Folding it into the
  // SQL would let a soft, model-inferred signal push a technique across
  // `minMatchSimilarity` — turning a re-rank into a filter.
  //
  // `attachAlternatives` has already run, so this sorts the finished results;
  // the relations it attached don't participate in the ordering.
  const intensity = input.intensity;
  return [...candidates]
    .map((row) => ({ row, adjusted: (row.score ?? 0) - intensityPenalty(row, intensity) }))
    .sort((a, b) => b.adjusted - a.adjusted)
    .map(({ row }) => row);
}
