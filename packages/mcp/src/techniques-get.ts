import {
  getTechnique as getTechniqueQuery,
  recordTechniquePractice,
  resolveProfileId,
  resolveTechniqueRef,
} from "@repo/db/queries";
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
  const technique = await getTechniqueQuery(slug);
  if (!technique) return null;

  // Usage is recorded here rather than inside `getTechniqueQuery`, which is now
  // a pure read — and this is the one surface where a lookup genuinely *is*
  // practice starting. In-app, `techniques_get` is the model reading a record
  // mid-sentence while the person has done nothing; over MCP it hands the
  // full `prompt` to an assistant that is about to run the technique, and
  // there is no later event to record instead. That asymmetry is why the
  // decision lives at each surface rather than in the shared query.
  //
  // Best-effort: a free tool must not fail because an analytics row didn't
  // land.
  const userId = requestContext.getStore()?.userId;
  if (userId) {
    try {
      const [profileId, ref] = await Promise.all([
        resolveProfileId(userId),
        resolveTechniqueRef(slug),
      ]);
      if (ref) await recordTechniquePractice(profileId, ref.id, "mcp");
    } catch (err) {
      console.error("[mcp] failed to record technique practice", err);
    }
  }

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
