import { prisma } from "../../src/index";
import { ACTIVITY_PROFILES, pick, randomInt } from "./activity";
import type { SeededProfile } from "./dev-users";

/** Seeds a spread of technique-usage rows per profile — every time a
 * technique's guided exercise was opened, not just the ones that became a
 * full session thread. Volume and time span come from each profile's
 * activity archetype. */
export async function seedTechniqueUsage(
  profiles: SeededProfile[],
): Promise<void> {
  const techniques = await prisma.technique.findMany({ select: { id: true } });
  if (techniques.length === 0) {
    console.log("No techniques found, skipping technique usage seed.");
    return;
  }

  const profileIds = profiles.map((p) => p.profileId);
  await prisma.techniqueUsage.deleteMany({
    where: { profileId: { in: profileIds } },
  });

  const now = Date.now();
  const data = profiles.flatMap((profile) => {
    const volume = ACTIVITY_PROFILES[profile.activity];
    return Array.from({ length: volume.techniqueUsages }, (_, i) => {
      const technique = pick(techniques);
      const createdAt = new Date(
        now - randomInt(0, volume.spanDays) * 24 * 60 * 60 * 1000 - i * 1000,
      );
      return {
        profileId: profile.profileId,
        techniqueId: technique.id,
        source: Math.random() < 0.25 ? "mcp" : "app",
        createdAt,
      };
    });
  });

  if (data.length > 0) {
    await prisma.techniqueUsage.createMany({ data });
  }
  console.log(
    `Seeded ${data.length} technique usages across ${profiles.length} profiles.`,
  );
}
