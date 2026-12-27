/**
 * Seeds the canonical catalogue **and** embeds its cues — the one command that
 * produces a complete, searchable technique catalogue in any environment,
 * production included.
 *
 * Why this exists rather than just `@repo/db`'s `seed-content.ts`: seeding and
 * embedding live on opposite sides of a one-way dependency. `seedTechniques`
 * creates `TechniqueCue` rows with `embedding = NULL`, embedding lives here in
 * `@repo/ai`, and `@repo/db` cannot import this package. So a content seed on
 * its own always leaves a catalogue that looks complete and returns nothing from
 * search — which is exactly what shipped: every preview deployment ran a full
 * seed and then served a catalogue with no vectors at all, silently, because an
 * empty search is a legitimate answer the chat card handles gracefully.
 *
 * Splitting those two steps across two commands is what made that failure
 * possible, so this puts them back together. `scripts/seed-content.ts` still
 * exists for the seed-only case and now says so at the top.
 *
 * Both halves are idempotent and safe to re-run:
 *   * content upserts on stable keys (techniques on `name`, exercises and
 *     articles on `slug`); the suggestion policy is create-if-missing so an
 *     admin's tuning survives.
 *   * embedding compares each cue's `embeddingSourceHash` first, so a re-run
 *     with nothing changed costs one query and no embedding calls.
 *
 * **`--conditions react-server` is not optional.** ../src/technique-embedding.ts
 * begins with `import "server-only"`, whose default export throws unless that
 * resolution condition is set. Next sets it; a bare `tsx` does not.
 *
 * Usage:
 *   DATABASE_URL="<target>" AZURE_RESOURCE_NAME="<name>" AZURE_API_KEY="<key>" \
 *     pnpm --filter @repo/ai exec tsx --conditions react-server \
 *       scripts/seed-content-and-embed.ts [--force]
 */
import { prisma } from "@repo/db";
import { seedContent } from "@repo/db/seed/content";
import { embedStaleCues } from "../src/technique-embedding";

async function main() {
  const force = process.argv.includes("--force");
  const target = process.env.DATABASE_URL?.match(/@([^/]+)\//)?.[1] ?? "(unknown host)";

  console.log(`Seeding canonical content into ${target}…`);
  await seedContent();

  console.log(`Embedding cues${force ? " (--force)" : ""}…`);
  const { embedded, skipped, failed } = await embedStaleCues({
    force,
    onProgress: (message) => console.log(`  ${message}`),
  });

  // Report the invariant that actually matters, not just the counts. A cue with
  // no vector is invisible to search, so "seeded" and "searchable" are different
  // claims and only the second one is worth making.
  const [total, embeddedTotal, reviewed, exerciseLinks] = await Promise.all([
    prisma.techniqueCue.count(),
    prisma.techniqueCue.count({ where: { NOT: { embeddingSourceHash: null } } }),
    prisma.techniqueCue.count({ where: { NOT: { reviewedAt: null } } }),
    prisma.techniqueExercise.count(),
  ]);

  console.log(
    `\nEmbedding: ${embedded} embedded, ${skipped} already current, ${failed} failed.`,
  );
  console.log(
    `Catalogue: ${total} cues — ${embeddedTotal} embedded, ${reviewed} reviewed. ` +
      `${exerciseLinks} technique-exercise links.`,
  );

  if (embeddedTotal < total) {
    console.error(
      `\n${total - embeddedTotal} cue(s) have no vector and are invisible to search. ` +
        `Re-run this script, or let /api/cron/cue-embeddings pick them up overnight.`,
    );
    process.exitCode = 1;
    return;
  }
  if (reviewed < total) {
    console.error(
      `\n${total - reviewed} cue(s) are unreviewed. Seeded cues are reviewed by ` +
        `construction, so these came from a drafting run — approve or delete them at /admin/cues.`,
    );
    process.exitCode = 1;
    return;
  }

  console.log("\nCatalogue is complete and searchable.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
