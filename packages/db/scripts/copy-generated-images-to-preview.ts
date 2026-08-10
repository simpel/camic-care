// One-off dev → preview sync for AI-generated hero images. `seed-if-preview.mjs`
// reseeds Article/Technique.imagePrompt text on every preview deploy (it's
// literal source content), but never calls the image generator — that costs
// real AI Gateway spend per image. This copies the already-generated
// ArticleImage/TechniqueImage rows straight from dev to preview instead of
// re-generating them, since their `url` (Vercel Blob, not Neon-branch-scoped)
// resolves identically from either database.
//
// Run only after preview has the current migrations applied (push to
// `preview`, let the Vercel deploy's `prisma migrate deploy` land) — the
// preview DB needs ArticleImage/TechniqueImage's current (slug-unique, no
// viewport/mode) shape before this can upsert into it.
//
// Usage (from repo root): pnpm --filter @repo/db exec tsx scripts/copy-generated-images-to-preview.ts
// Needs PREVIEW_DATABASE_URL set (pull via `pnpm env:pull:preview` into
// apps/web/.env.local, then copy its DATABASE_URL here manually — this script
// deliberately doesn't read packages/db/.env, since that's the dev
// connection string devs don't expect a script to silently repoint).

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const previewUrl = process.env.PREVIEW_DATABASE_URL;
if (!previewUrl) {
  console.error("Set PREVIEW_DATABASE_URL (preview's DATABASE_URL, not DIRECT_URL) and re-run.");
  process.exit(1);
}

const dev = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const preview = new PrismaClient({ adapter: new PrismaPg({ connectionString: previewUrl }) });

async function main() {
  const [articleImages, techniqueImages] = await Promise.all([
    dev.articleImage.findMany(),
    dev.techniqueImage.findMany(),
  ]);

  console.log(`Copying ${articleImages.length} article image(s), ${techniqueImages.length} technique image(s)…`);

  for (const row of articleImages) {
    await preview.articleImage.upsert({
      where: { slug: row.slug },
      create: { slug: row.slug, url: row.url, prompt: row.prompt, model: row.model, createdBy: row.createdBy },
      update: { url: row.url, prompt: row.prompt, model: row.model, createdBy: row.createdBy },
    });
  }

  for (const row of techniqueImages) {
    await preview.techniqueImage.upsert({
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
    await preview.$disconnect();
  });
