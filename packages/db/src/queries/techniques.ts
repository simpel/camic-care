import { Prisma, prisma } from "../index";
import { resolveProfileId } from "./profile";

const SIMILARITY_THRESHOLD = 0.15;
const MAX_RESULTS = 10;

type TechniqueSearchRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  area: string;
  school: string;
  matchedTrigger: string | null;
  score: number | null;
};

export type TechniqueSearchResult = TechniqueSearchRow;

export type SearchTechniquesInput = {
  query?: string;
  area?: string;
  school?: string;
};

/**
 * `query` is matched against name, description, and trigger example phrases
 * via pg_trgm similarity (see technique_trigger_examples_trgm_idx), so
 * paraphrased client language ("keeps replaying the argument") can still
 * find a technique whose trigger example reads differently.
 */
export async function searchTechniques({
  query,
  area,
  school,
}: SearchTechniquesInput): Promise<TechniqueSearchResult[]> {
  const filters: Prisma.Sql[] = [];
  if (area) filters.push(Prisma.sql`a.name ILIKE ${area}`);
  if (school) filters.push(Prisma.sql`s.name ILIKE ${school}`);

  let rows: TechniqueSearchRow[];
  if (!query) {
    const where = filters.length
      ? Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`
      : Prisma.empty;

    rows = await prisma.$queryRaw<TechniqueSearchRow[]>(Prisma.sql`
      SELECT t.id, t.slug, t.name, t.description, a.name AS area, s.name AS school,
             NULL::text AS "matchedTrigger", NULL::float AS score
      FROM technique t
      JOIN area a ON a.id = t."areaId"
      JOIN school s ON s.id = t."schoolId"
      ${where}
      ORDER BY t.name ASC
      LIMIT ${MAX_RESULTS}
    `);
  } else {
    const matchesQuery = Prisma.sql`(
      similarity(t.name, ${query}) > ${SIMILARITY_THRESHOLD}
      OR similarity(t.description, ${query}) > ${SIMILARITY_THRESHOLD}
      OR similarity(technique_trigger_examples_to_text(t."triggerExamples"), ${query}) > ${SIMILARITY_THRESHOLD}
    )`;
    const where = Prisma.sql`WHERE ${Prisma.join([matchesQuery, ...filters], " AND ")}`;

    rows = await prisma.$queryRaw<TechniqueSearchRow[]>(Prisma.sql`
      SELECT t.id, t.slug, t.name, t.description, a.name AS area, s.name AS school,
             (
               SELECT te FROM unnest(t."triggerExamples") AS te
               ORDER BY similarity(te, ${query}) DESC
               LIMIT 1
             ) AS "matchedTrigger",
             GREATEST(
               similarity(t.name, ${query}),
               similarity(t.description, ${query}),
               similarity(technique_trigger_examples_to_text(t."triggerExamples"), ${query})
             ) AS score
      FROM technique t
      JOIN area a ON a.id = t."areaId"
      JOIN school s ON s.id = t."schoolId"
      ${where}
      ORDER BY score DESC
      LIMIT ${MAX_RESULTS}
    `);
  }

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
 * technique session (button clicks via startSessionForTechnique, the
 * model's own sessions_start tool call) so the assistant's first word is
 * the same regardless of who triggered it.
 */
export function techniqueSessionOpener(
  name: string,
  tagline: string | null,
  bestForSummary: string | null,
): string {
  const lead = tagline || bestForSummary;
  return lead
    ? `Let's work through **${name}** together — ${lead}`
    : `Let's work through **${name}** together.`;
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
