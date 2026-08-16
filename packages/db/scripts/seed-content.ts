// Runs just the canonical CMS-content seeders (techniques + articles)
// against whatever DATABASE_URL is set — unlike `prisma/seed/index.ts`'s
// full seed (dev users, sessions, checkins…), these two are safe in any
// environment: `seedTechniques` upserts on `Technique.name`, `seedArticles`
// upserts on `Article.slug`, and neither touches anything else. See
// packages/db/AGENTS.md's note on `seedTechniques` being exposed narrowly
// for exactly this reason.
//
// Usage: DATABASE_URL="<target>" pnpm --filter @repo/db exec tsx scripts/seed-content.ts

import "dotenv/config";
import { seedSchoolsAndAreas } from "../prisma/seed/schools-and-areas";
import { seedArticles } from "../prisma/seed/articles";
import { seedTechniques } from "../prisma/seed/techniques";

async function main() {
  const target = process.env.DATABASE_URL?.match(/@([^/]+)\//)?.[1] ?? "(unknown host)";
  console.log(`Seeding schools/areas + techniques + articles into ${target}…`);
  await seedSchoolsAndAreas();
  await seedTechniques();
  await seedArticles();
  console.log("Done.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
