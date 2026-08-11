// Runs just the canonical model-preset baseline seeder against whatever
// DATABASE_URL is set — safe in any environment, including production, the
// same way scripts/seed-content.ts is: seedModelPresets() only fills in
// missing GatewayModel/ModelPreset/FeatureModelAssignment rows, never
// overwrites an admin's configured margin or feature reassignment. See
// prisma/seed/model-presets.ts's doc comment.
//
// Usage: DATABASE_URL="<target>" pnpm --filter @repo/db exec tsx scripts/seed-model-presets.ts

import "dotenv/config";
import { seedModelPresets } from "../prisma/seed/model-presets";

async function main() {
  const target = process.env.DATABASE_URL?.match(/@([^/]+)\//)?.[1] ?? "(unknown host)";
  console.log(`Seeding model-preset baseline into ${target}…`);
  await seedModelPresets();
  console.log("Done.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
