import {
  searchTechniques as searchTechniquesQuery,
  type SearchTechniquesInput as SearchTechniquesQueryInput,
  type TechniqueSearchResult as TechniqueSearchResultRow,
} from "@repo/db/queries";
import { techniqueUrl } from "./site-url";

// Wire contract keeps "category" (input and output) even though the DB
// model is now Area — see @repo/mcp/CLAUDE.md: free-tool JSON is a
// compatibility contract, connected assistants already parse this key.
export type SearchTechniquesInput = {
  query?: string;
  category?: string;
  school?: string;
};

export type TechniqueSearchResult = Omit<TechniqueSearchResultRow, "area"> & {
  category: string;
  url: string;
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
  const rows = await searchTechniquesQuery({
    query,
    area: category,
    school,
  } satisfies SearchTechniquesQueryInput);
  return rows.map(({ area, ...row }) => ({
    ...row,
    category: area,
    url: techniqueUrl(row.slug),
  }));
}
