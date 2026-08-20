import { Prisma, prisma } from "../index";
import { resolveProfileId } from "./profile";

const MAX_RESULTS = 10;

/** Minimum cosine similarity (1 - cosine distance) for a vector match to
 * count as a real hit rather than noise — the semantic-search analog of the
 * old pg_trgm SIMILARITY_THRESHOLD. A vector KNN query always returns its
 * nearest neighbors even when none of them are a good match (unlike trigram
 * similarity, which naturally returns nothing below its threshold), so this
 * is what keeps "found nothing relevant" a real, distinguishable outcome —
 * both for callers (an empty array still means "no catalogue technique
 * fits," the system prompt's cue to fall back to a generic session) and for
 * `TechniqueSearchEvent` logging below. */
const MIN_MATCH_SIMILARITY = 0.3;

type TechniqueSearchRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  area: string;
  school: string;
  score: number | null;
};

export type TechniqueSearchResult = TechniqueSearchRow;

export type SearchTechniquesInput = {
  /** Pre-computed embedding of the caller's query text (see
   * `@repo/ai/technique-embedding`'s `embedText`) — this stays a pure,
   * LLM-free data-access read (consistent with the rest of this file), so
   * embedding the query is the caller's job, not this function's. Omit to
   * browse by `area`/`school` alone with no ranking. */
  queryEmbedding?: number[];
  area?: string;
  school?: string;
};

/** Best-effort, content-gap-only logging — see `TechniqueSearchEvent`'s doc
 * comment in schema.prisma for what this is for and why it carries no query
 * text or profileId. Never lets a logging failure surface to the caller. */
async function recordSearchEvent(hadResults: boolean, topScore: number | null): Promise<void> {
  try {
    await prisma.techniqueSearchEvent.create({ data: { hadResults, topScore } });
  } catch (err) {
    console.error("[db] failed to record technique search event", err);
  }
}

export async function searchTechniques({
  queryEmbedding,
  area,
  school,
}: SearchTechniquesInput): Promise<TechniqueSearchResult[]> {
  const filters: Prisma.Sql[] = [];
  if (area) filters.push(Prisma.sql`a.name ILIKE ${area}`);
  if (school) filters.push(Prisma.sql`s.name ILIKE ${school}`);

  if (!queryEmbedding) {
    const where = filters.length
      ? Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`
      : Prisma.empty;

    return prisma.$queryRaw<TechniqueSearchRow[]>(Prisma.sql`
      SELECT t.id, t.slug, t.name, t.description, a.name AS area, s.name AS school, NULL::float AS score
      FROM technique t
      JOIN area a ON a.id = t."areaId"
      JOIN school s ON s.id = t."schoolId"
      ${where}
      ORDER BY t.name ASC
      LIMIT ${MAX_RESULTS}
    `);
  }

  // Prisma has no native vector scalar (Technique.embedding is
  // `Unsupported("vector(1536)")`), so both the cast and the distance
  // operator are raw SQL — `<=>` is pgvector's cosine-distance operator. No
  // approximate index (HNSW/IVFFlat) backs this: at this catalog's size a
  // plain sequential exact-KNN scan is both exact and fast (see the
  // embedding column's own doc comment in schema.prisma).
  const vectorLiteral = `[${queryEmbedding.join(",")}]`;
  const where = Prisma.sql`WHERE t.embedding IS NOT NULL${
    filters.length ? Prisma.sql` AND ${Prisma.join(filters, " AND ")}` : Prisma.empty
  }`;

  const nearest = await prisma.$queryRaw<TechniqueSearchRow[]>(Prisma.sql`
    SELECT t.id, t.slug, t.name, t.description, a.name AS area, s.name AS school,
           1 - (t.embedding <=> ${vectorLiteral}::vector) AS score
    FROM technique t
    JOIN area a ON a.id = t."areaId"
    JOIN school s ON s.id = t."schoolId"
    ${where}
    ORDER BY t.embedding <=> ${vectorLiteral}::vector ASC
    LIMIT ${MAX_RESULTS}
  `);

  const rows = nearest.filter((r) => (r.score ?? 0) >= MIN_MATCH_SIMILARITY);

  await recordSearchEvent(rows.length > 0, nearest[0]?.score ?? null);

  return rows;
}

export type TechniqueRef = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  bestForSummary: string | null;
};

/**
 * Lean, non-side-effecting slug lookup for resolving a technique's id
 * before a foreign-key write (e.g. ChatThread.techniqueId). Unlike
 * getTechnique, this must not bump usageCount/log TechniqueUsage.
 */
export async function resolveTechniqueRef(slug: string): Promise<TechniqueRef | null> {
  return prisma.technique.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, tagline: true, bestForSummary: true },
  });
}

/**
 * The line a session opens on when nobody (human or model) has typed
 * anything into it yet — shared by every entry point that starts a fresh
 * technique session — `startSessionForTechnique` from a technique page, the
 * chat card's start button via `POST /api/chat/sessions`, a session
 * invite's click route — so the assistant's first word is the same
 * regardless of which one opened it.
 *
 * `context` is optional because not every entry point has any: a cold
 * click on a technique's own detail page has no prior conversation to draw
 * from, so `startSessionForTechnique` never passes one. A start from the chat
 * card does: the model wrote that sentence onto the card as
 * `techniques_search`'s `context`, and the tap posts it back — which is what
 * lets a session open already grounded in the conversation instead of
 * re-asking. It's appended as its own sentence
 * rather than woven into the lead-in, since it's the caller's own
 * free-written text, not a fixed phrase this function controls the
 * grammar of.
 */
export function techniqueSessionOpener(
  name: string,
  tagline: string | null,
  bestForSummary: string | null,
  context?: string | null,
): string {
  const lead = tagline || bestForSummary;
  const intro = lead
    ? `Let's work through **${name}** together — ${lead}`
    : `Let's work through **${name}** together.`;
  return context ? `${intro} ${context}` : intro;
}

export type TechniqueSummary = { slug: string; name: string; description: string };

/**
 * Lean, non-mutating summary for a hover/preview card (name + one-line
 * description). Unlike getTechnique it does not bump usageCount or log a
 * TechniqueUsage row — it's used to enrich inline links in /learn articles,
 * which are reads, not usage.
 */
export async function getTechniqueSummary(
  slug: string,
): Promise<TechniqueSummary | null> {
  return prisma.technique.findUnique({
    where: { slug },
    select: { slug: true, name: true, description: true },
  });
}

export type TechniqueDetail = {
  slug: string;
  name: string;
  description: string;
  prompt: string;
  area: string;
  school: string;
  indications: string | null;
  contraindications: string | null;
  triggerExamples: string[];
  variables: {
    name: string;
    label: string;
    type: string;
    description: string;
    required: boolean;
    options: string[];
  }[];
};

export type TechniqueUsageSource = "app" | "mcp";

/**
 * Fetches the full technique record and records usage (increments the
 * technique's usageCount, and — when `userId` is known — logs a
 * TechniqueUsage row tagged with `source`). `userId` is optional because
 * techniques_get is callable without authentication.
 */
export async function getTechnique(
  slug: string,
  userId?: string,
  source: TechniqueUsageSource = "app",
): Promise<TechniqueDetail | null> {
  const technique = await prisma.technique.findUnique({
    where: { slug },
    include: {
      area: true,
      school: true,
      variables: { orderBy: { order: "asc" } },
    },
  });
  if (!technique) return null;

  const profileId = userId ? await resolveProfileId(userId) : undefined;

  await prisma.$transaction([
    prisma.technique.update({
      where: { slug },
      data: { usageCount: { increment: 1 } },
    }),
    ...(profileId
      ? [prisma.techniqueUsage.create({ data: { profileId, techniqueId: technique.id, source } })]
      : []),
  ]);

  return {
    slug: technique.slug,
    name: technique.name,
    description: technique.description,
    prompt: technique.prompt,
    area: technique.area.name,
    school: technique.school.name,
    indications: technique.indications,
    contraindications: technique.contraindications,
    triggerExamples: technique.triggerExamples,
    variables: technique.variables.map((v) => ({
      name: v.name,
      label: v.label,
      type: v.type,
      description: v.description,
      required: v.required,
      options: v.options,
    })),
  };
}
