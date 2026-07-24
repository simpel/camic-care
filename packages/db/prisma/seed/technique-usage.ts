import { prisma } from "../../src/index";
import { resolveProfileId } from "../../src/queries/profile";

const ADMIN_USER_ID = "dev-seed-admin";
const USAGE_COUNT = 14;
const SPAN_DAYS = 30;

export async function seedTechniqueUsage() {
  const techniques = await prisma.technique.findMany({ select: { id: true } });
  if (techniques.length === 0) {
    console.log("No techniques found, skipping technique usage seed.");
    return;
  }

  const profileId = await resolveProfileId(ADMIN_USER_ID);
  await prisma.techniqueUsage.deleteMany({ where: { profileId } });

  const now = Date.now();
  const data = Array.from({ length: USAGE_COUNT }, (_, i) => {
    const technique = techniques[Math.floor(Math.random() * techniques.length)]!;
    const createdAt = new Date(now - Math.floor(Math.random() * SPAN_DAYS * 24 * 60 * 60 * 1000) - i * 1000);
    return {
      profileId,
      techniqueId: technique.id,
      createdAt,
    };
  });

  await prisma.techniqueUsage.createMany({ data });
  console.log(`Seeded ${data.length} technique usages for admin user.`);
}
