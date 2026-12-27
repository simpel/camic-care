// One-off: downloads hero images still served from Vercel Blob into Postgres
// and repoints their rows. Safe to re-run; imported images are skipped, and a
// failed download leaves its row alone.
//
// In the production container:
//   cd /migrate && node_modules/.bin/tsx scripts/import-blob-images.ts
// Uses DATABASE_URL.

import "dotenv/config";
import { prisma } from "../src/index";
import { storeHeroImageFile, type HeroImageKind } from "../src/queries/hero-image-files";

async function importImage(kind: HeroImageKind, row: { slug: string; url: string }): Promise<string> {
  const response = await fetch(row.url);
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${row.url}`);
  const mediaType = (response.headers.get("content-type") ?? "").split(";")[0]!.trim();
  return storeHeroImageFile({
    kind,
    slug: row.slug,
    bytes: new Uint8Array(await response.arrayBuffer()),
    mediaType,
  });
}

async function main() {
  const where = { url: { startsWith: "http" } };
  const [articles, techniques] = await Promise.all([
    prisma.articleImage.findMany({ where }),
    prisma.techniqueImage.findMany({ where }),
  ]);

  let failed = 0;
  const attempt = async (label: string, work: () => Promise<unknown>) => {
    try {
      await work();
      console.log(`ok   ${label}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${label}: ${error instanceof Error ? error.message : error}`);
    }
  };

  for (const row of articles) {
    await attempt(`learn/${row.slug}`, async () =>
      prisma.articleImage.update({ where: { id: row.id }, data: { url: await importImage("learn", row) } }),
    );
  }
  for (const row of techniques) {
    await attempt(`techniques/${row.slug}`, async () =>
      prisma.techniqueImage.update({ where: { id: row.id }, data: { url: await importImage("techniques", row) } }),
    );
  }

  console.log(`${articles.length + techniques.length - failed} imported, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
