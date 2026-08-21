import { createHash } from "node:crypto";
import type { CueKind } from "../../src/index";
import type { TechniqueSeed } from "./types";

/** Ownership boundary for `seedTechniques`' cue write.
 *
 * `seed_authored` and `projected` rows belong to the seed files and are
 * rewritten on every run — that's the same "revert to canonical content" stance
 * the technique copy itself has. `admin_authored` and `llm_drafted` rows were
 * created through `/admin/cues` and are **never** touched here: reverting
 * authored copy is one thing, silently deleting a cue someone added in response
 * to a real miss is another. */
export const SEED_OWNED_CUE_ORIGINS = ["seed_authored", "projected"] as const;

/** Stamped on every seeded cue so it passes the live-search gate (which
 * excludes only unreviewed `llm_drafted` rows). A fixed constant rather than
 * `new Date()` so reseeding is idempotent instead of rewriting every row's
 * timestamp on each run. */
export const SEED_CUE_REVIEWED_AT = new Date("2026-08-22T10:00:00.000Z");
export const SEED_CUE_REVIEWED_BY = "seed";

/** Projected cues carry the technique's own clinical and marketing prose into
 * the vector space. Weighted below 1 deliberately: that prose is written in a
 * register no one types in, so it should be *reachable* without outranking a
 * cue that actually sounds like a person. */
const PROJECTED_CUE_WEIGHT = 0.8;

/** Upper bound on a projected cue's length. A whole `indications` paragraph
 * embeds to a diffuse vector that is mediocre at everything; splitting it into
 * sentence-sized pieces gives each one a sharp direction, and max-over-cues
 * means the best piece is what counts. */
const MAX_PROJECTED_CUE_CHARS = 260;
const MIN_PROJECTED_CUE_CHARS = 40;
const MAX_PROJECTED_CUES_PER_FIELD = 3;

/** Deterministic cue id, so the same cue text keeps the same row — and
 * therefore its embedding — across reseeds. Without this, every seed run would
 * delete and recreate all ~350 cues, dropping every vector and forcing a full
 * re-embed (and leaving search dead in the window between the two).
 *
 * Same reasoning as the deterministic `technique-${slug}` id in techniques.ts,
 * with the text hashed in because a cue has no natural key: reword a cue and it
 * becomes a new row whose embedding is correctly recomputed, while the old row
 * is cleaned up as no-longer-seeded. */
export function cueSeedId(techniqueSlug: string, kind: CueKind, text: string): string {
  const digest = createHash("sha1").update(`${kind}\n${text}`).digest("hex").slice(0, 12);
  return `cue-${techniqueSlug}-${kind}-${digest}`;
}

/** Splits prose into embeddable, sentence-aligned chunks under
 * `MAX_PROJECTED_CUE_CHARS`. Sentences longer than the cap pass through whole
 * rather than being cut mid-clause — a truncated sentence embeds worse than a
 * long one. */
function chunkProse(prose: string): string[] {
  const sentences = prose
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (!current) {
      current = sentence;
    } else if (`${current} ${sentence}`.length <= MAX_PROJECTED_CUE_CHARS) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);

  return chunks.filter((chunk) => chunk.length >= MIN_PROJECTED_CUE_CHARS);
}

export type ResolvedCue = {
  id: string;
  kind: CueKind;
  text: string;
  weight: number;
  origin: "seed_authored" | "projected";
};

/** Every cue a technique should have in the database: the hand-authored ones
 * from its seed file, plus `indication`/`summary` cues projected from prose
 * already on the row.
 *
 * Projecting rather than hand-copying means `indications` and
 * `tagline`/`bestForSummary` participate in retrieval without a second place to
 * keep them in sync — and those fields were, before this, the best "when does
 * this fit" text in the record and entirely invisible to search. */
export function resolveCues(technique: TechniqueSeed, slug: string): ResolvedCue[] {
  const cues: ResolvedCue[] = technique.cues.map((cue) => ({
    id: cueSeedId(slug, cue.kind, cue.text),
    kind: cue.kind,
    text: cue.text,
    weight: cue.weight ?? 1,
    origin: "seed_authored" as const,
  }));

  const projected: { kind: CueKind; source: string }[] = [
    { kind: "indication", source: technique.indications },
    {
      kind: "summary",
      source: [technique.tagline, technique.bestForSummary].filter(Boolean).join(" "),
    },
    // The differentiator is the only prose in the record written to say when a
    // technique is right *and its near neighbour is wrong*, and it was the last
    // such field invisible to search. The retrieval eval returned a forbidden
    // near-neighbour in 11 of 19 boundary cases — every one a colliding pair
    // failing in both directions, which is the signature of cues that describe
    // the topic rather than the precondition. The preconditions were already
    // written down: TIPP's differentiator says the marker is "I can't think
    // straight", which is verbatim the case it lost.
    //
    // Carries a known hazard, deliberately taken and deliberately measurable.
    // A differentiator names its competitors ("Choose this over STOPP,
    // Diaphragmatic Breathing or Grounding when…"), so those names now sit in
    // this technique's vectors and could pull it toward queries meant for them.
    // `forbiddenHits` on the retrieval eval is exactly the metric that would
    // rise if that outweighs the gain — compare a run before and after before
    // trusting this, and revert the entry rather than tuning around it if the
    // number goes the wrong way.
    { kind: "differentiator", source: technique.differentiator },
  ];

  for (const { kind, source } of projected) {
    for (const text of chunkProse(source).slice(0, MAX_PROJECTED_CUES_PER_FIELD)) {
      cues.push({
        id: cueSeedId(slug, kind, text),
        kind,
        text,
        weight: PROJECTED_CUE_WEIGHT,
        origin: "projected",
      });
    }
  }

  // A projected chunk can coincide with an authored cue verbatim; the
  // deterministic id makes that collision visible here rather than as a
  // primary-key violation mid-upsert.
  const seen = new Set<string>();
  return cues.filter((cue) => {
    if (seen.has(cue.id)) return false;
    seen.add(cue.id);
    return true;
  });
}
