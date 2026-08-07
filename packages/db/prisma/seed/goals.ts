import { prisma, type GoalSource, type GoalStatus } from "../../src/index";
import {
  ACTIVITY_PROFILES,
  daysAgoAt,
  pick,
  randomInt,
  sampleDistinct,
} from "./activity";
import type { SeededProfile } from "./dev-users";

const GOAL_LABELS = [
  "Sleep 7+ hours most nights",
  "Speak up in one meeting a week",
  "Practice grounding when anxious",
  "Reduce doomscrolling before bed",
  "Reconnect with an old friend",
  "Exercise three times a week",
  "Journal every morning",
  "Set a boundary with a coworker",
  "Try one new social activity a week",
  "Reduce catastrophic thinking",
  "Build a consistent wind-down routine",
  "Speak kinder to myself",
  "Address conflict directly instead of avoiding it",
  "Take a lunch break away from my desk",
  "Say no without over-explaining",
  "Call a family member once a week",
  "Notice and name feelings as they come up",
  "Cut back on caffeine after 2pm",
];

const STATUS_WEIGHTS: { status: GoalStatus; weight: number }[] = [
  { status: "mentioned", weight: 3 },
  { status: "progressing", weight: 5 },
  { status: "achieved", weight: 2 },
];

const SOURCE_WEIGHTS: { source: GoalSource; weight: number }[] = [
  { source: "extracted", weight: 3 },
  { source: "manual", weight: 1 },
];

function weightedPick<T extends { weight: number }>(options: T[]): T {
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  let roll = Math.random() * total;
  for (const option of options) {
    roll -= option.weight;
    if (roll <= 0) return option;
  }
  return options[options.length - 1]!;
}

/** Seeds a spread of Goal rows per profile — some just mentioned, some
 * actively being worked on, some achieved — volume driven by each profile's
 * activity archetype. */
export async function seedGoals(profiles: SeededProfile[]): Promise<void> {
  const profileIds = profiles.map((p) => p.profileId);
  await prisma.goal.deleteMany({ where: { profileId: { in: profileIds } } });

  const data = profiles.flatMap((profile) => {
    const volume = ACTIVITY_PROFILES[profile.activity];
    const labels = sampleDistinct(GOAL_LABELS, volume.goals);

    return labels.map((label) => {
      const firstMentioned = daysAgoAt(randomInt(1, volume.spanDays));
      // Derived from firstMentioned's own timestamp, not a second independent
      // daysAgoAt() call — daysAgoAt jitters by up to a day and randomizes
      // the time of day, so two separate calls aren't guaranteed to land in
      // day order even when their "days ago" arguments are.
      const msSinceFirst = Date.now() - firstMentioned.getTime();
      const lastMentioned =
        msSinceFirst > 0
          ? new Date(firstMentioned.getTime() + Math.random() * msSinceFirst)
          : firstMentioned;

      return {
        profileId: profile.profileId,
        label,
        status: weightedPick(STATUS_WEIGHTS).status,
        source: weightedPick(SOURCE_WEIGHTS).source,
        firstMentioned,
        lastMentioned,
        createdAt: firstMentioned,
      };
    });
  });

  if (data.length > 0) {
    await prisma.goal.createMany({ data });
  }
  console.log(
    `Seeded ${data.length} goals across ${profiles.length} profiles.`,
  );
}
