/**
 * Bulk (re)embeds every `TechniqueCue` — the manual entry point to the same
 * `embedStaleCues` the preview build step, the nightly cron and the admin
 * re-embed action all call, so none of the four can drift apart.
 *
 * Rarely the right entry point now that the model is configuration:
 * `/admin/operations`' "Embedding model" card switches
 * `RetrievalConfig.embeddingModelId` **and re-embeds in the same action**,
 * which is what a model change should look like. This remains the way to
 * re-embed from a terminal against an environment with no admin session, and
 * `--force` the way to re-embed unchanged text against an unchanged model —
 * a model change needs no flag, since `cueEmbeddingSourceHash` folds the id in
 * and invalidates every hash on its own.
 *
 * Lives in @repo/ai rather than @repo/db/scripts (where seed-content.ts lives)
 * because it needs the embedding call itself, which is a @repo/ai module —
 * @repo/db has no dependency on @repo/ai (the dependency runs the other way),
 * so a script needing both has to live on this side. That asymmetry is also why
 * the automated preview step hangs off `apps/web`'s build rather than
 * `@repo/db`'s: apps/web is the first place both packages are in scope.
 *
 * **`--conditions react-server` is not optional.** ../src/technique-embedding.ts
 * begins with `import "server-only"` (required of anything under
 * packages/ai/src that imports @repo/db — see .agents/rules/ai/
 * subpath-exports.md), and that package's default export throws outright
 * unless the `react-server` resolution condition is set. Next sets it; a bare
 * `tsx` does not.
 *
 * This is why the predecessor of this script, `embed-techniques.ts`, could
 * never actually run: it was not merely absent from every build chain, its
 * documented invocation threw on the first import. That is the likeliest reason
 * nobody noticed preview deployments were serving a catalogue with no
 * embeddings at all.
 *
 * Usage:
 *   DATABASE_URL="<target>" pnpm --filter @repo/ai exec tsx --conditions react-server scripts/embed-cues.ts [--force]
 */
import { prisma } from "@repo/db";
import { embedStaleCues } from "../src/technique-embedding";

async function main() {
  const force = process.argv.includes("--force");
  const target = process.env.DATABASE_URL?.match(/@([^/]+)\//)?.[1] ?? "(unknown host)";

  const total = await prisma.techniqueCue.count();
  console.log(`Embedding cues against ${target}${force ? " (--force)" : ""} — ${total} in catalogue…`);

  const { embedded, skipped, failed } = await embedStaleCues({
    force,
    onProgress: (message) => console.log(`  ${message}`),
  });

  console.log(`Done. ${embedded} embedded, ${skipped} already up to date, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
