import "dotenv/config";
import { seedDevUsers } from "./dev-users";
import { seedSchoolsAndAreas } from "./schools-and-areas";
import { seedTechniques } from "./techniques";
import { seedTechniqueUsage } from "./technique-usage";
import { seedConversationSummaries } from "./conversation-summaries";
import { seedMoodCheckins } from "./mood-checkins";

async function main() {
  // On Vercel, NODE_ENV is "production" for both preview and production
  // builds — VERCEL_ENV is what actually distinguishes them. Block real
  // production outright; otherwise fall back to NODE_ENV for local runs
  // (VERCEL_ENV is unset there).
  const isVercelProduction = process.env.VERCEL_ENV === "production";
  const isLocalProduction = !process.env.VERCEL_ENV && process.env.NODE_ENV === "production";
  if (isVercelProduction || isLocalProduction) {
    throw new Error("Seeding is not allowed in production");
  }

  await seedDevUsers();
  await seedSchoolsAndAreas();
  await seedTechniques();
  await seedTechniqueUsage();
  await seedConversationSummaries();
  await seedMoodCheckins();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { prisma } = await import("../../src/index");
    await prisma.$disconnect();
  });
