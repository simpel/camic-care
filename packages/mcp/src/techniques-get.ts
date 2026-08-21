import { getTechnique as getTechniqueQuery } from "@repo/db/queries";
import { requestContext } from "./request-context";
import { techniqueUrl } from "./site-url";

export type TechniqueDetail = {
  slug: string;
  name: string;
  description: string;
  prompt: string;
  category: string;
  school: string;
  indications: string | null;
  contraindications: string | null;
  /** Derived from the technique's `utterance` cues, no longer a stored column.
   * The key stays because it's a compatibility contract — connected assistants
   * already parse it (see @repo/mcp/CLAUDE.md) — and `utterance` cues are
   * exactly what the old array held. */
  triggerExamples: string[];
  url: string;
  /** Facets appended *after* `url`/`variables` on purpose. The field order of
   * this object is itself part of the wire contract (see below), so new keys go
   * on the end rather than anywhere they'd read more naturally. */
  differentiator: string | null;
  intensity: { min: number; max: number };
  durationMinutes: { min: number; max: number };
  effort: string;
  modality: string;
  variables: {
    name: string;
    label: string;
    type: string;
    description: string;
    required: boolean;
    options: string[];
  }[];
};

export async function getTechnique(
  slug: string,
): Promise<TechniqueDetail | null> {
  const userId = requestContext.getStore()?.userId;

  const technique = await getTechniqueQuery(slug, userId, "mcp");
  if (!technique) return null;

  // Field order matters here: it must match the pre-refactor serialized
  // JSON output exactly (url before variables), so this can't be a plain
  // `{ ...technique, url }` spread.
  return {
    slug: technique.slug,
    name: technique.name,
    description: technique.description,
    prompt: technique.prompt,
    // Field stays "category" in the wire contract even though the DB model
    // is now Area — see @repo/mcp/CLAUDE.md: free-tool JSON keys are a
    // compatibility contract, connected assistants already parse this key.
    category: technique.area,
    school: technique.school,
    indications: technique.indications,
    contraindications: technique.contraindications,
    triggerExamples: technique.triggerExamples,
    url: techniqueUrl(technique.slug),
    variables: technique.variables,
    // Appended after `variables` so every pre-existing key keeps its position.
    differentiator: technique.differentiator,
    intensity: technique.intensity,
    durationMinutes: technique.durationMinutes,
    effort: technique.effort,
    modality: technique.modality,
  };
}
