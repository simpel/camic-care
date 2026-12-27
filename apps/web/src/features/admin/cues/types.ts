import type { CueKind, CueOrigin } from "@repo/db";

/** Ordered to read as an authoring checklist rather than alphabetically: the
 * four registers a human writes, then the two projected from the technique's own
 * prose. A technique with no `somatic` or `behavior` cues is missing the shapes
 * real messages most often arrive in, and that gap should be visible at a
 * glance. Shared with the technique edit form so both surfaces group the same
 * way. */
export const CUE_KIND_ORDER = [
  "utterance",
  "somatic",
  "behavior",
  "situation",
  "indication",
  "summary",
  "differentiator",
] as const;

/** The four an admin may author. `indication`, `summary` and `differentiator` are
 * regenerated from `indications`/`tagline`/`bestForSummary`/`differentiator` by
 * `seedTechniques`, so hand-writing one would be overwritten on the next
 * reseed — edit the technique's own field instead. */
export const AUTHORABLE_CUE_KINDS = [
  "utterance",
  "somatic",
  "behavior",
  "situation",
] as const;

export type AuthorableCueKind = (typeof AUTHORABLE_CUE_KINDS)[number];

export const CUE_KIND_LABELS: Record<CueKind, string> = {
  utterance: "What they might write",
  somatic: "Body only",
  behavior: "Behaviour only",
  situation: "Situation only",
  indication: "From indications",
  summary: "From tagline / best for",
  differentiator: "From differentiator",
};

/** One-line guidance per authorable kind, shown next to the add form. These are
 * the distinctions that decide whether a cue is useful or noise, so they belong
 * in front of whoever is writing one rather than in a doc comment. */
export const CUE_KIND_HINTS: Record<AuthorableCueKind, string> = {
  utterance: "A whole sentence someone types. “I can't switch my brain off.”",
  somatic: "Body only, no emotion word. “chest is tight, can't sit still”",
  behavior: "What they did or stopped doing. “been in bed since Thursday”",
  situation: "The circumstance only. “my sister said that thing again”",
};

export const CUE_ORIGIN_LABELS: Record<CueOrigin, string> = {
  seed_authored: "Seed",
  llm_drafted: "Drafted",
  admin_authored: "Admin",
  projected: "Projected",
};

/** A row in the review queue. */
export type CueReviewRow = {
  id: string;
  text: string;
  kind: CueKind;
  weight: number;
  techniqueId: string;
  techniqueName: string;
  techniqueSlug: string;
};

/** A row in the performance table. Derived shape rather than the raw query
 * result: `startRateLabel` is computed server-side so the client component stays
 * a dumb prop consumer, matching how `PresetRow` carries `stale`. */
export type CuePerformanceViewRow = {
  id: string;
  text: string;
  kind: CueKind;
  origin: CueOrigin;
  weight: number;
  reviewed: boolean;
  embedded: boolean;
  techniqueId: string;
  techniqueName: string;
  matches: number;
  starts: number;
  /** "—" when never matched: untested is not the same as never chosen, and a
   * literal 0% would read as a failing cue rather than an unseen one. */
  startRateLabel: string;
};
