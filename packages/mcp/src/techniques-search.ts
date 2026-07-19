import { Prisma, prisma } from "@repo/db";
import { techniqueUrl } from "./site-url";

const SIMILARITY_THRESHOLD = 0.15;
const MAX_RESULTS = 10;

type TechniqueSearchRow = {
  slug: string;
  name: string;
  description: string;
  category: string;
  school: string;
  matchedTrigger: string | null;
  score: number | null;
};

export type TechniqueSearchResult = TechniqueSearchRow & { url: string };

export type SearchTechniquesInput = {
  query?: string;
  category?: string;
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
  category,
  school,
}: SearchTechniquesInput): Promise<TechniqueSearchResult[]> {
  const filters: Prisma.Sql[] = [];
  if (category) filters.push(Prisma.sql`c.name ILIKE ${category}`);
  if (school) filters.push(Prisma.sql`s.name ILIKE ${school}`);

  let rows: TechniqueSearchRow[];
  if (!query) {
    const where = filters.length
      ? Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}`
      : Prisma.empty;

    rows = await prisma.$queryRaw<TechniqueSearchRow[]>(Prisma.sql`
      SELECT t.slug, t.name, t.description, c.name AS category, s.name AS school,
             NULL::text AS "matchedTrigger", NULL::float AS score
      FROM technique t
      JOIN category c ON c.id = t."categoryId"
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
      SELECT t.slug, t.name, t.description, c.name AS category, s.name AS school,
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
      JOIN category c ON c.id = t."categoryId"
      JOIN school s ON s.id = t."schoolId"
      ${where}
      ORDER BY score DESC
      LIMIT ${MAX_RESULTS}
    `);
  }

  return rows.map((row) => ({ ...row, url: techniqueUrl(row.slug) }));
}
