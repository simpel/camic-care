import "dotenv/config";
import { seedDevUsers } from "./dev-users";
import { seedSchoolsAndCategories } from "./schools-and-categories";
import { seedTechniques } from "./techniques";
import { seedTechniqueUsage } from "./technique-usage";
import { seedConversationSummaries } from "./conversation-summaries";
import { seedMoodCheckins } from "./mood-checkins";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Seeding is not allowed in production");
  }

  await seedDevUsers();
  await seedSchoolsAndCategories();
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
