import "server-only";
import { z } from "zod";
import { prisma } from "@repo/db";
import { runGenerateObject } from "./run-llm";

/**
 * Drafts `TechniqueCue` candidates for one technique from its own published copy.
 *
 * This was `scripts/draft-cues.ts`'s body until it acquired a second caller.
 * `/api/cron/cue-drafting` runs it unattended against the techniques
 * `getMissClusters` says people keep almost reaching, and the CLI script still
 * runs it by hand against a slug; both go through this one function so the
 * prompt, the schema and the kind list can't drift into two versions.
 *
 * **What it does not do: write anything.** It returns candidates. The two
 * callers differ entirely in what they do with them — the script prints a
 * pasteable seed array for a human to edit, the cron writes them as
 * `origin: "llm_drafted"`, `reviewedAt: null` rows and *deliberately leaves them
 * unembedded* so `cueGate()` keeps them out of live search until someone
 * approves them at `/admin/cues`. Keeping the write out of here is what makes
 * both of those safe: nothing this module returns can affect what a person is
 * offered until a human has looked at it.
 *
 * **Why it's metered.** Unlike the embedding calls in ./technique-embedding.ts,
 * this is open-ended generation rather than a bounded lookup, so it goes through
 * `run-llm.ts`'s wrapper like everything else (see packages/ai/AGENTS.md — the
 * `embedText`/`embedQuery` exception explicitly does not extend to this). That
 * means every caller must supply a `userId` with credits.
 */

/** Mirrors `CueKind` minus the three projected kinds — `indication`, `summary`
 * and `differentiator` are derived mechanically from the technique's prose by
 * `seedTechniques`, so asking a model to write them would just be paraphrasing
 * text we already have. */
export const DRAFTABLE_KINDS = ["utterance", "somatic", "behavior", "situation"] as const;

export type DraftableKind = (typeof DRAFTABLE_KINDS)[number];

/** Target spread per technique. Deliberately weighted toward `utterance` (the
 * commonest shape of a real turn) while guaranteeing the three registers the
 * original trigger examples had none of. Also read as *ratios* by
 * `draftSpread()` when a caller asks for a different total. */
const TARGET_PER_KIND: Record<DraftableKind, number> = {
  utterance: 4,
  somatic: 3,
  behavior: 3,
  situation: 2,
};

/** What the prompt asks for when no `count` is given — the sum of
 * `TARGET_PER_KIND`, i.e. exactly what the CLI script asked for before this
 * module existed. */
export const DEFAULT_DRAFT_COUNT = Object.values(TARGET_PER_KIND).reduce((a, b) => a + b, 0);

export type DraftedCue = { kind: DraftableKind; text: string };

/**
 * Distributes `count` cues across the four kinds in `TARGET_PER_KIND`'s
 * proportions, largest-remainder, so a smaller ask stays a *mix* rather than
 * silently becoming four utterances.
 *
 * Exact at `DEFAULT_DRAFT_COUNT`: `draftSpread(12)` is `TARGET_PER_KIND` itself,
 * which is the property that keeps the CLI's prompt byte-identical to the one it
 * sent before the split.
 */
export function draftSpread(count: number): Record<DraftableKind, number> {
  const wanted = Math.max(0, Math.floor(count));
  const ideals = DRAFTABLE_KINDS.map((kind) => ({
    kind,
    ideal: (TARGET_PER_KIND[kind] * wanted) / DEFAULT_DRAFT_COUNT,
  }));

  const spread = {} as Record<DraftableKind, number>;
  for (const { kind, ideal } of ideals) spread[kind] = Math.floor(ideal);

  // Hand out what flooring dropped, biggest fractional part first. Ties break
  // toward the kind listed first in `DRAFTABLE_KINDS`, which is the same
  // utterance-first bias the ratios already express.
  let remaining = wanted - Object.values(spread).reduce((a, b) => a + b, 0);
  const byRemainder = [...ideals].sort((a, b) => b.ideal - Math.floor(b.ideal) - (a.ideal - Math.floor(a.ideal)));
  for (const { kind } of byRemainder) {
    if (remaining <= 0) break;
    spread[kind] += 1;
    remaining -= 1;
  }

  return spread;
}

const CueDraftSchema = z.object({
  cues: z
    .array(
      z.object({
        kind: z.enum(DRAFTABLE_KINDS).catch("utterance"),
        text: z.string(),
      }),
    )
    .catch([]),
});

const SYSTEM_PROMPT = [
  "You write search cues for a therapy-technique catalogue. A cue is one thing a person",
  "might actually type into a chat, or one state they might describe being in, that should",
  "surface this technique.",
  "",
  "Cues are matched semantically against real messages, so they must sound like a person,",
  "not like a clinician. Rules that matter more than fluency:",
  "",
  "- Never paraphrase the technique's own description or its clinical indications. A cue that",
  "  reads like catalogue copy is worse than no cue: it matches other techniques' copy rather",
  "  than anything a person says.",
  "- Never name the technique, its school, or any therapy jargon. People don't.",
  "- Vary length hard. Some cues are one clause and lowercase with no full stop. Real messages",
  "  are often fragments.",
  "- `utterance`: a whole sentence someone types about how they feel or what they think.",
  "- `somatic`: body only, no emotion word at all. 'chest is tight, can't sit still'.",
  "- `behavior`: what they did or stopped doing, no feeling named. 'been in bed since Thursday'.",
  "- `situation`: the circumstance only, no feeling named. 'my sister said that thing again'.",
  "- Stay inside what this technique is actually for. If a cue would fit a neighbouring",
  "  technique equally well, it belongs to neither — make it specific or drop it.",
].join("\n");

function buildPrompt(t: {
  name: string;
  description: string;
  indications: string | null;
  contraindications: string | null;
  bestForSummary: string | null;
  differentiator: string | null;
  existing: string[];
  neighbours: { name: string; description: string }[];
  spread: Record<DraftableKind, number>;
}): string {
  const spread = DRAFTABLE_KINDS.filter((k) => t.spread[k] > 0)
    .map((k) => `${t.spread[k]} ${k}`)
    .join(", ");
  return [
    `Technique: ${t.name}`,
    `What it does: ${t.description}`,
    t.indications ? `When it fits: ${t.indications}` : "",
    t.differentiator ? `Chosen over its neighbours when: ${t.differentiator}` : "",
    t.bestForSummary ? `Best for: ${t.bestForSummary}` : "",
    t.contraindications ? `Not a fit when: ${t.contraindications}` : "",
    "",
    // The neighbours are in the prompt to be avoided, not matched. The catalogue's
    // real failure mode is a cue that pulls traffic to the wrong member of a
    // cluster (TIPP vs STOPP vs breathing), and the model can only steer clear of
    // that boundary if it knows where the boundary is.
    t.neighbours.length
      ? [
          "Nearby techniques in the catalogue. Do NOT write cues that would fit these:",
          ...t.neighbours.map((n) => `- ${n.name}: ${n.description}`),
          "",
        ].join("\n")
      : "",
    t.existing.length
      ? ["Cues this technique already has. Do not repeat or lightly reword them:", ...t.existing.map((e) => `- ${e}`), ""].join("\n")
      : "",
    `Write roughly ${spread}.`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Asks the model for cue candidates for one technique.
 *
 * Returns whatever the model produced, unfiltered beyond the schema: judging a
 * candidate is the caller's job, because the two callers judge differently (a
 * human reading the CLI's output, `selectCuesToWrite` de-duplicating for the
 * cron). The one thing enforced here is `count` — a caller that asked for six
 * never gets nine, which is what makes the cron's per-technique cap real rather
 * than a suggestion in a prompt.
 *
 * Throws when the technique doesn't exist, and propagates whatever `run-llm.ts`
 * throws (including `UsageLimitError` when the metered account is out of
 * credits) — both are conditions the caller has to decide about.
 */
export async function draftCuesForTechnique(input: {
  techniqueId: string;
  /** The account the generation is metered against. There is no `Profile` behind
   * catalogue curation, so this is a real, disposable account with credits —
   * `EVAL_USER_ID` (packages/db/prisma/seed/eval-user.ts) in both callers. */
  userId: string;
  /** Upper bound on returned cues. Omit for `DEFAULT_DRAFT_COUNT`'s spread with
   * no cap applied afterwards — the CLI's original behaviour. */
  count?: number;
}): Promise<DraftedCue[]> {
  const technique = await prisma.technique.findUnique({
    where: { id: input.techniqueId },
    select: {
      id: true,
      name: true,
      description: true,
      indications: true,
      contraindications: true,
      bestForSummary: true,
      differentiator: true,
      areaId: true,
      cues: { select: { text: true, kind: true } },
    },
  });
  if (!technique) throw new Error(`No technique with id "${input.techniqueId}".`);

  // Same area = the techniques this one is most likely to be confused with.
  const neighbours = await prisma.technique.findMany({
    where: { areaId: technique.areaId, id: { not: technique.id } },
    select: { name: true, description: true },
  });

  const { cues } = await runGenerateObject({
    userId: input.userId,
    feature: "technique_cue_draft",
    schema: CueDraftSchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt({
      ...technique,
      // The projected kinds are excluded from "already has" for the same reason
      // they're excluded from `DRAFTABLE_KINDS`: they are the technique's own
      // prose, and every one of them is already in the prompt above under its
      // own heading. `differentiator` joins the two this filter originally
      // named — it was added to `CueKind` after this prompt was written, and
      // listing those chunks twice only spends tokens telling the model not to
      // repeat text it was just shown.
      existing: technique.cues
        .filter((c) => c.kind !== "indication" && c.kind !== "summary" && c.kind !== "differentiator")
        .map((c) => c.text),
      neighbours,
      spread: draftSpread(input.count ?? DEFAULT_DRAFT_COUNT),
    }),
  });

  return input.count === undefined ? cues : cues.slice(0, input.count);
}
