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

  await syncTechniqueUsageCounts();

  console.log(
    `Seeded ${data.length} technique usages across ${profiles.length} profiles.`,
  );
}

/**
 * Recomputes every `Technique.usageCount` from the `TechniqueUsage` rows that
 * actually exist.
 *
 * `usageCount` used to be a hand-authored number in each technique's seed file
 * — 417 for diaphragmatic breathing, 19 for the CPT worksheet — invented to
 * make the homepage's "most practised" strip and `/areas/[slug]` look plausible
 * in a fresh database. It's a real counter (`getTechnique` increments it in the
 * same transaction that writes the usage row), so the fiction meant the two
 * disagreed from the first seed onwards.
 *
 * Deriving it here keeps the ordering plausible *and* internally consistent:
 * the number shown is the number of rows behind it. Runs after the usage rows
 * are written, and is the only writer of this column outside `getTechnique`.
 */
async function syncTechniqueUsageCounts(): Promise<void> {
  const counts = await prisma.techniqueUsage.groupBy({
    by: ["techniqueId"],
    _count: { _all: true },
  });

  const counted = new Map(counts.map((row) => [row.techniqueId, row._count._all]));
  const techniques = await prisma.technique.findMany({ select: { id: true } });

  await prisma.$transaction(
    techniques.map((technique) =>
      prisma.technique.update({
        where: { id: technique.id },
        data: { usageCount: counted.get(technique.id) ?? 0 },
      }),
    ),
  );
}
