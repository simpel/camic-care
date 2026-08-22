/**
 * Drafts `TechniqueCue` candidates for a technique from its own published copy,
 * and prints them as a TypeScript `cues:` array ready to paste into a seed file.
 *
 * **What this is for.** The 26 seeded techniques already have their cues
 * authored and reviewed (see packages/db/prisma/seed/techniques/*.ts). This
 * script exists for the 27th: a new technique, or a register that turns out to
 * be under-covered once `/admin/cues`' performance view has real traffic on it.
 * It is an authoring aid whose output a human owns, and it writes nothing.
 *
 * **Why it prints instead of writing.** Its output is a draft, and the value of
 * a cue is entirely in whether it sounds like something a person would actually
 * type. A model will happily produce ten fluent paraphrases of the clinical
 * description, which is exactly the failure mode cues exist to fix — so the
 * output has to pass a human's eye before it goes near a seed file. Writing the
 * file directly would make skipping that the path of least resistance.
 *
 * The generation itself lives in ../src/cue-drafting.ts, because it has a second
 * caller now: `/api/cron/cue-drafting` drafts for the techniques
 * `getMissClusters` says people keep almost reaching, and parks the result in
 * `/admin/cues`' review queue (`origin: "llm_drafted"`, unembedded, invisible to
 * live search until approved). This file is the by-hand path to the same
 * function — same prompt, same schema, same kinds — and the only one whose
 * output goes into a seed file.
 *
 * **Why it's metered.** Unlike the embedding calls in
 * ../src/technique-embedding.ts, this is open-ended generation rather than a
 * bounded lookup, so it goes through `run-llm.ts`'s wrapper like everything
 * else. That means it needs a `userId` with credits — the disposable eval user
 * (`EVAL_USER_ID`, see packages/db/prisma/seed/eval-user.ts) is the intended
 * one. Reviewing the drafts costs nothing; generating them costs a little.
 *
 * `--conditions react-server` is not optional: ../src/cue-drafting.ts starts
 * with `import "server-only"`, whose default export throws under a bare `tsx`.
 *
 * Usage:
 *   DATABASE_URL="<target>" EVAL_USER_ID="<id>" \
 *     pnpm --filter @repo/ai exec tsx --conditions react-server \
 *     scripts/draft-cues.ts <technique-slug>
 */
import { prisma } from "@repo/db";
import { draftCuesForTechnique } from "../src/cue-drafting";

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
    console.error("Usage: tsx --conditions react-server scripts/draft-cues.ts <technique-slug>");
    process.exit(1);
  }
  const userId = process.env.EVAL_USER_ID;
  if (!userId) {
    console.error("EVAL_USER_ID is required — this call is metered through run-llm.ts.");
    process.exit(1);
  }

  // The slug is this script's argument; everything below the CLI works in ids.
  const technique = await prisma.technique.findUnique({
    where: { slug },
    select: { id: true, name: true },
  });
  if (!technique) {
    console.error(`No technique with slug "${slug}".`);
    process.exit(1);
  }

  // No `count`: by hand, more candidates to reject is strictly better, since
  // rejecting them is free and the whole point of printing them.
  const cues = await draftCuesForTechnique({ techniqueId: technique.id, userId });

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
