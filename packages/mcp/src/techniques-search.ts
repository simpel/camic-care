import {
  searchTechniques as searchTechniquesQuery,
  type SearchTechniquesInput as SearchTechniquesQueryInput,
  type TechniqueSearchResult as TechniqueSearchResultRow,
} from "@repo/db/queries";
import { embedText } from "@repo/ai/technique-embedding";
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
 * `query` is matched semantically (vector embedding similarity, see
 * `@repo/ai/technique-embedding`) against name, description, and trigger
 * example phrases, so paraphrased client language ("keeps replaying the
 * argument") can still find a technique whose trigger example reads
 * differently.
 */
export async function searchTechniques({
  query,
  category,
  school,
}: SearchTechniquesInput): Promise<TechniqueSearchResult[]> {
  const queryEmbedding = query ? await embedText(query) : undefined;
  const rows = await searchTechniquesQuery({
    queryEmbedding,
    area: category,
    school,
  } satisfies SearchTechniquesQueryInput);
  return rows.map(({ area, ...row }) => ({
    ...row,
    category: area,
    url: techniqueUrl(row.slug),
  }));
}
