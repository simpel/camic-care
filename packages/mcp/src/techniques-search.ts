import {
  searchTechniques as searchTechniquesQuery,
  type SearchTechniquesInput,
  type TechniqueSearchResult as TechniqueSearchResultRow,
} from "@repo/db/queries";
import { techniqueUrl } from "./site-url";

export type { SearchTechniquesInput };

export type TechniqueSearchResult = TechniqueSearchResultRow & { url: string };

/**
 * `query` is matched against name, description, and trigger example phrases
 * via pg_trgm similarity (see technique_trigger_examples_trgm_idx), so
 * paraphrased client language ("keeps replaying the argument") can still
 * find a technique whose trigger example reads differently.
 */
export async function searchTechniques(
  input: SearchTechniquesInput,
): Promise<TechniqueSearchResult[]> {
  const rows = await searchTechniquesQuery(input);
  return rows.map((row) => ({ ...row, url: techniqueUrl(row.slug) }));
}
