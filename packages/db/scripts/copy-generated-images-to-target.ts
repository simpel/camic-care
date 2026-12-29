// One-off dev → target sync for AI-generated hero images (target = preview
// or production). Neither environment's seed calls the image generator —
// that costs real image-generation spend per image — so this copies the
// already-generated ArticleImage/TechniqueImage rows straight from dev
// and their HeroImageFile bytes instead of re-generating them.
//
// Run only after the target has the current migrations applied, and — for
// production specifically — after its Article/Technique/School/Area catalog
// is seeded (`scripts/seed-content.ts`); ArticleImage/TechniqueImage are a
// loose slug join, not an FK, so upserting one for a slug with no matching
// Article/Technique silently creates an orphan that never renders.
//
// Usage (from repo root): pnpm --filter @repo/db exec tsx scripts/copy-generated-images-to-target.ts
// Needs TARGET_DATABASE_URL set to the target's DATABASE_URL.
// Deliberately doesn't read packages/db/.env for the target —
// that's the dev connection string, and a script silently repointing it is
// exactly the footgun this avoids.

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

// eslint-disable-next-line turbo/no-undeclared-env-vars -- run by hand, never through turbo
const targetUrl = process.env.TARGET_DATABASE_URL;
if (!targetUrl) {
  console.error("Set TARGET_DATABASE_URL to the target's DATABASE_URL and re-run.");
  process.exit(1);
}

const dev = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const target = new PrismaClient({ adapter: new PrismaPg({ connectionString: targetUrl }) });

async function main() {
  const [articleImages, techniqueImages, files] = await Promise.all([
    dev.articleImage.findMany(),
    dev.techniqueImage.findMany(),
    dev.heroImageFile.findMany(),
  ]);

  console.log(`Copying ${articleImages.length} article image(s), ${techniqueImages.length} technique image(s)…`);

  // Bytes first, so no copied row ever points at a missing file.
  for (const { kind, slug, hash, mediaType, data } of files) {
    await target.heroImageFile.upsert({
      where: { kind_slug: { kind, slug } },
      create: { kind, slug, hash, mediaType, data },
      update: { hash, mediaType, data },
    });
  }

  for (const row of articleImages) {
    await target.articleImage.upsert({
      where: { slug: row.slug },
      create: { slug: row.slug, url: row.url, prompt: row.prompt, model: row.model, createdBy: row.createdBy },
      update: { url: row.url, prompt: row.prompt, model: row.model, createdBy: row.createdBy },
    });
  }

  for (const row of techniqueImages) {
    await target.techniqueImage.upsert({
      where: { slug: row.slug },
      create: { slug: row.slug, url: row.url, prompt: row.prompt, model: row.model, createdBy: row.createdBy },
      update: { url: row.url, prompt: row.prompt, model: row.model, createdBy: row.createdBy },
    });
  }

  console.log("Done.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await dev.$disconnect();
    await target.$disconnect();
  });
