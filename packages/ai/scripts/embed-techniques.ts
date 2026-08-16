/**
 * Bulk (re)embeds every technique in the catalog — the initial backfill
 * path for the `Technique.embedding` column, and the tool to reach for
 * after switching `TECHNIQUE_EMBEDDING_MODEL_ID` (packages/ai/src/
 * technique-embedding.ts) to a different model, since every existing row's
 * vector would otherwise be stale against the new model's space.
 *
 * Lives in @repo/ai rather than @repo/db/scripts (where seed-content.ts and
 * seed-model-presets.ts live) because it needs the embedding call itself,
 * which is a @repo/ai module — @repo/db has no dependency on @repo/ai (the
 * dependency runs the other way), so a script needing both has to live on
 * this side.
 *
 * Skips a technique whose `embeddingSourceHash` already matches its current
 * name/description/triggerExamples — pass --force to recompute everyone
 * regardless (e.g. after a model change).
 *
 * Usage:
 *   DATABASE_URL="<target>" pnpm --filter @repo/ai exec tsx scripts/embed-techniques.ts [--force]
 */
import { prisma } from "@repo/db";
import { embedAndSaveTechnique, techniqueEmbeddingSourceHash } from "../src/technique-embedding";

async function main() {
  const force = process.argv.includes("--force");
  const target = process.env.DATABASE_URL?.match(/@([^/]+)\//)?.[1] ?? "(unknown host)";

  const techniques = await prisma.technique.findMany({
    select: { id: true, name: true, description: true, triggerExamples: true, embeddingSourceHash: true },
  });

  console.log(`Embedding ${techniques.length} techniques against ${target}${force ? " (--force)" : ""}…`);

  let embedded = 0;
  let skipped = 0;
  for (const technique of techniques) {
    const currentHash = techniqueEmbeddingSourceHash(technique);
    if (!force && technique.embeddingSourceHash === currentHash) {
      skipped++;
      continue;
    }
    try {
      await embedAndSaveTechnique(technique);
      embedded++;
      console.log(`  embedded: ${technique.name}`);
    } catch (err) {
      console.error(`  FAILED: ${technique.name}`, err);
    }
  }

  console.log(`Done. ${embedded} embedded, ${skipped} already up to date.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
