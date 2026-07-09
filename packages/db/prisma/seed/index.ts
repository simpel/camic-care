import "dotenv/config";
import { seedDevUsers } from "./dev-users";
import { seedSchoolsAndCategories } from "./schools-and-categories";
import { seedTechniques } from "./techniques";

async function main() {
  await seedDevUsers();
  await seedSchoolsAndCategories();
  await seedTechniques();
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
