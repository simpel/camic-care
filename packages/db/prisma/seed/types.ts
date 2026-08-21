import type {
  CueKind,
  ProactiveTier,
  RelationKind,
  TechniqueEffort,
  TechniqueModality,
  TechniqueRequirement,
} from "../../src/index";

export type VariableType = "string" | "number" | "select" | "boolean";

export type VariableSeed = {
  name: string;
  label: string;
  type: VariableType;
  description: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
};

/** One thing a person might say, or one state they might be in, that should
 * surface this technique — the unit retrieval embeds. Replaces the flat
 * `triggerExamples: string[]` these files used to carry.
 *
 * The `kind` spread is the point, not decoration. Every technique in this
 * catalogue used to carry exactly three well-formed, emotionally-literate
 * sentences ("My emotions are at like a 10 out of 10"), and real chat turns
 * arrive as body-only reports, behaviour-only reports, bare circumstances and
 * fragments. Authoring against `CueKind` makes the gaps visible.
 *
 * `indication` and `summary` cues are **not** written here — `seedTechniques`
 * projects them from `indications`/`tagline`/`bestForSummary` so that prose
 * participates in retrieval without being duplicated by hand. */
export type CueSeed = {
  kind: Exclude<CueKind, "indication" | "summary">;
  text: string;
  /** Precision dial, multiplied into this cue's similarity before the max.
   * Defaults to 1. Drop below 1 for a cue that should be reachable without
   * outranking a canonical one. */
  weight?: number;
};

/** A directed edge to another technique, by slug. What `indications` already
 * says in prose — TIPP hands off to STOPP and Grounding by name — made
 * queryable, so a search result can carry "if this is too much, try X". */
export type RelationSeed = {
  to: string;
  kind: RelationKind;
  note?: string;
};

export type TechniqueSeed = {
  name: string;
  description: string;
  school: string;
  area: string;
  prompt: string;
  evidenceSource: string;
  indications: string;
  contraindications: string;
  tagline: string;
  benefitSummary: string;
  bestForSummary: string;
  safetyNote: string;
  /** One or two lines on when to choose this over its near neighbours,
   * returned in search results so the model picks among candidates rather than
   * trusting rank 1. Write it as a choice against a named alternative — the
   * clusters that need it are TIPP/STOPP/breathing/grounding,
   * restructuring/ABC/defusion, exposure/ERP, and values/committed action. */
  differentiator: string;
  icon: string;
  completionCriteria: string;

  // ── Matching facets ──
  /** Distress band this is designed for, 0-10 — the scale TIPP's own
   * `distressLevel` variable already asks for. A soft re-rank signal. */
  intensity: { min: number; max: number };
  /** Typical wall-clock span in minutes. A hard filter when the person states
   * a constraint, so be honest about the upper bound. */
  durationMinutes: { min: number; max: number };
  modality: TechniqueModality;
  effort: TechniqueEffort;
  /** Whether this may be surfaced without the person having asked. Read the
   * enum's doc comment in schema.prisma before choosing anything but
   * `freely` — this is the field that keeps a low suggestion threshold safe. */
  proactiveTier: ProactiveTier;
  requires?: TechniqueRequirement[];

  cues: CueSeed[];
  relations?: RelationSeed[];

  /** What the invented instrument for this technique should depict — see
   * `packages/ai/src/admin-image.ts`'s doc comment for how this feeds the
   * shared design-language template (technique kind: framed as something
   * picked up and used, not a decorative symbol). */
  imagePrompt: string;
  variables: VariableSeed[];
};
