import { prisma } from "../../src/index";
import { ACTIVITY_PROFILES, daysAgoAt, pick, randomInt } from "./activity";
import type { SeededProfile } from "./dev-users";

const NOTES = [
  "Rough week, low energy.",
  "A bit steadier today.",
  "Sleep has been better.",
  "Handled the meeting without spiraling.",
  "Good stretch lately.",
  "Genuinely good day.",
  "Hard to get out of bed this morning.",
  "Felt anxious most of the day.",
  "Small win: went for a walk.",
  "Argued with a family member, still a bit shaken.",
  "Nothing notable, just an average day.",
  "Proud of how I handled that conversation.",
];

const TAGS = [
  "sleep",
  "work stress",
  "anxiety",
  "family",
  "exercise",
  "low energy",
  "good day",
  "social",
  "relationship",
  "self-care",
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/** A gentle random walk rather than a fixed trend — some profiles drift up,
 * some down, some stay flat, same as real mood history would look. */
function generateRatings(count: number): number[] {
  let rating = randomInt(2, 4);
  const ratings: number[] = [];
  for (let i = 0; i < count; i++) {
    if (Math.random() < 0.55) {
      rating = clamp(rating + (Math.random() < 0.5 ? -1 : 1), 1, 5);
    }
    ratings.push(rating);
  }
  return ratings;
}

/** Seeds a spread of mood check-ins per profile, volume and time span driven
 * by each profile's activity archetype rather than one fixed sample. */
export async function seedMoodCheckins(
  profiles: SeededProfile[],
): Promise<void> {
  const profileIds = profiles.map((p) => p.profileId);
  await prisma.moodCheckin.deleteMany({
    where: { profileId: { in: profileIds } },
  });

  const data = profiles.flatMap((profile) => {
    const volume = ACTIVITY_PROFILES[profile.activity];
    if (volume.checkins === 0) return [];

    const ratings = generateRatings(volume.checkins);
    const step = volume.spanDays / volume.checkins;

    return ratings.map((rating, i) => {
      const daysAgo = Math.max(
        0,
        Math.round(
          volume.spanDays -
            i * step -
            randomInt(0, Math.max(1, Math.floor(step / 2))),
        ),
      );
      return {
        profileId: profile.profileId,
        rating,
        note: Math.random() < 0.35 ? pick(NOTES) : null,
        tags: Math.random() < 0.4 ? [pick(TAGS)] : [],
        source: Math.random() < 0.25 ? "mcp" : "app",
        createdAt: daysAgoAt(daysAgo),
      };
    });
  });

  if (data.length > 0) {
    await prisma.moodCheckin.createMany({ data });
  }
  console.log(
    `Seeded ${data.length} mood check-ins across ${profiles.length} profiles.`,
  );
}
