/**
 * Drafts `TechniqueCue` candidates for a technique from its own published copy,
 * and prints them as a TypeScript `cues:` array ready to paste into a seed file.
 *
 * **What this is for.** The 26 seeded techniques already have their cues
 * authored and reviewed (see packages/db/prisma/seed/techniques/*.ts). This
 * script exists for the 27th: a new technique, or a register that turns out to
 * be under-covered once `/admin/cues`' performance view has real traffic on it.
 * It is an authoring aid whose output a human owns, not a step in any automated
 * path — nothing calls it, and the seed does not depend on it.
 *
 * **Why it prints instead of writing.** Its output is a draft, and the value of
 * a cue is entirely in whether it sounds like something a person would actually
 * type. A model will happily produce ten fluent paraphrases of the clinical
 * description, which is exactly the failure mode cues exist to fix — so the
 * output has to pass a human's eye before it goes near a seed file. Writing the
 * file directly would make skipping that the path of least resistance.
 *
 * **Why it's metered.** Unlike the embedding calls in
 * ../src/technique-embedding.ts, this is open-ended generation rather than a
 * bounded lookup, so it goes through `run-llm.ts`'s wrapper like everything
 * else. That means it needs a `userId` with credits — the disposable eval user
 * (`EVAL_USER_ID`, see packages/db/prisma/seed/eval-user.ts) is the intended
 * one. Reviewing the drafts costs nothing; generating them costs a little.
 *
 * Usage:
 *   DATABASE_URL="<target>" EVAL_USER_ID="<id>" \
 *     pnpm --filter @repo/ai exec tsx scripts/draft-cues.ts <technique-slug>
 */
import { z } from "zod";
import { prisma } from "@repo/db";
import { runGenerateObject } from "../src/run-llm";

/** Mirrors `CueKind` minus the two projected kinds — `indication` and `summary`
 * are derived mechanically from the technique's prose by `seedTechniques`, so
 * asking a model to write them would just be paraphrasing text we already have. */
const DRAFTABLE_KINDS = ["utterance", "somatic", "behavior", "situation"] as const;

/** Target spread per technique. Deliberately weighted toward `utterance` (the
 * commonest shape of a real turn) while guaranteeing the three registers the
 * original trigger examples had none of. */
const TARGET_PER_KIND: Record<(typeof DRAFTABLE_KINDS)[number], number> = {
  utterance: 4,
  somatic: 3,
  behavior: 3,
  situation: 2,
};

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
}): string {
  const spread = DRAFTABLE_KINDS.map((k) => `${TARGET_PER_KIND[k]} ${k}`).join(", ");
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

/** Emits the draft as a pasteable `cues:` array. Long strings are left on one
 * line — prettier reflows them, and a script guessing at line breaks produces
 * diffs that fight the formatter. */
function formatAsSeed(cues: { kind: string; text: string }[]): string {
  const lines = ["  cues: ["];
  for (const cue of cues) {
    lines.push("    {");
    lines.push(`      kind: "${cue.kind}",`);
    lines.push(`      text: ${JSON.stringify(cue.text)},`);
    lines.push("    },");
  }
  lines.push("  ],");
  return lines.join("\n");
}

async function main() {
  const slug = process.argv[2];
  if (!slug) {
    console.error("Usage: tsx scripts/draft-cues.ts <technique-slug>");
    process.exit(1);
  }
  const userId = process.env.EVAL_USER_ID;
  if (!userId) {
    console.error("EVAL_USER_ID is required — this call is metered through run-llm.ts.");
    process.exit(1);
  }

  const technique = await prisma.technique.findUnique({
    where: { slug },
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
  if (!technique) {
    console.error(`No technique with slug "${slug}".`);
    process.exit(1);
  }

  // Same area = the techniques this one is most likely to be confused with.
  const neighbours = await prisma.technique.findMany({
    where: { areaId: technique.areaId, id: { not: technique.id } },
    select: { name: true, description: true },
  });

  const { cues } = await runGenerateObject({
    userId,
    feature: "technique_cue_draft",
    schema: CueDraftSchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt({
      ...technique,
      existing: technique.cues
        .filter((c) => c.kind !== "indication" && c.kind !== "summary")
        .map((c) => c.text),
      neighbours,
    }),
  });

  if (cues.length === 0) {
    console.error("Model returned no cues.");
    process.exit(1);
  }

  console.log(`\n// ${cues.length} drafted cues for ${technique.name} — REVIEW BEFORE COMMITTING.`);
  console.log("// Delete anything that restates the description, could fit a neighbouring");
  console.log("// technique, or doesn't sound like something a person would type.\n");
  console.log(formatAsSeed(cues));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
