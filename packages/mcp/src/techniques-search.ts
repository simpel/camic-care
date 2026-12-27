import {
  searchTechniques as searchTechniquesQuery,
  getTechniqueSearchPolicy,
  type SearchTechniquesInput as SearchTechniquesQueryInput,
  type TechniqueSearchResult as TechniqueSearchResultRow,
} from "@repo/db/queries";
import { embedQuery } from "@repo/ai/technique-embedding";
import { techniqueUrl } from "./site-url";

// Wire contract keeps "category" (input and output) even though the DB
// model is now Area — see @repo/mcp/CLAUDE.md: free-tool JSON is a
// compatibility contract, connected assistants already parse this key.
export type SearchTechniquesInput = {
  query?: string;
  category?: string;
  school?: string;
  /** Only return techniques that fit in this many minutes. */
  maxMinutes?: number;
};

/** The wire shape. `id` and `matchedCueId` are stripped: they're internal
 * identifiers an external client can do nothing with, and `matchedCueId` in
 * particular would leak the catalogue's retrieval internals into a public
 * contract we'd then have to keep. */
export type TechniqueSearchResult = Omit<
  TechniqueSearchResultRow,
  "area" | "id" | "matchedCueId"
> & {
  category: string;
  url: string;
};

/**
 * `query` is matched semantically (vector embedding similarity, see
 * `@repo/ai/technique-embedding`) against each technique's individually
 * embedded cues, so paraphrased client language ("keeps replaying the
 * argument") can still find a technique whose own phrasings read differently.
 *
 * **An MCP search is never proactive.** An external assistant calling this tool
 * is acting on a request, so there is no unprompted card to guard against and
 * the `ProactiveTier` restriction doesn't apply — the whole catalogue is
 * visible, exactly as it was before tiers existed. That restriction exists to
 * keep the in-app suggestion gate safe at a low threshold (see
 * `Technique.proactiveTier`'s doc comment); it is not a general access control,
 * and treating it as one here would silently remove three techniques from a
 * contract that already publishes them.
 */
export async function searchTechniques({
  query,
  category,
  school,
  maxMinutes,
}: SearchTechniquesInput): Promise<TechniqueSearchResult[]> {
  const [queryEmbedding, policy] = await Promise.all([
    query ? embedQuery(query) : undefined,
    getTechniqueSearchPolicy(),
  ]);

  const rows = await searchTechniquesQuery({
    queryEmbedding,
    area: category,
    school,
    maxMinutes,
    policy,
    proactive: false,
  } satisfies SearchTechniquesQueryInput);

  return rows.map(({ area, id: _id, matchedCueId: _matchedCueId, ...row }) => ({
    ...row,
    category: area,
    url: techniqueUrl(row.slug),
  }));
}
