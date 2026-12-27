// Runs just the canonical CMS-content seeders — schools/areas, techniques and
// their cues/facets/relations, exercises, articles, and the suggestion policy.
// Unlike `prisma/seed/index.ts`'s full seed (dev users, sessions, checkins…),
// these are safe in any environment: each one upserts canonical content on a
// stable key or is create-if-missing, and none touch user data. See
// packages/db/AGENTS.md.
//
// **This leaves cues unembedded, so search will return nothing.** Embedding
// lives in @repo/ai, which this package can't import. For a complete, searchable
// catalogue in one command, use that side instead:
//
//   DATABASE_URL="<target>" pnpm --filter @repo/ai exec tsx \
//     --conditions react-server scripts/seed-content-and-embed.ts
//
// Usage: DATABASE_URL="<target>" pnpm --filter @repo/db exec tsx scripts/seed-content.ts

import "dotenv/config";
import { seedContent } from "../prisma/seed/content";

async function main() {
  const target = process.env.DATABASE_URL?.match(/@([^/]+)\//)?.[1] ?? "(unknown host)";
  console.log(`Seeding canonical content into ${target}…`);
  await seedContent();
  console.log("Done. Cues are NOT embedded — see the note at the top of this file.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
