import { prisma, type GoalSource, type GoalStatus } from "../index";
import { resolveProfileId } from "./profile";

export type { GoalSource, GoalStatus };

export const DEFAULT_GOALS_LIST_LIMIT = 20;
export const MAX_GOALS_LIST_LIMIT = 50;

export type SaveGoalInput = {
  label: string;
  /** Defaults to "mentioned" when omitted — a newly stated goal with no
   * visible progress yet, matching the status wording used by the ephemeral
   * goal extraction in the patterns insight (@repo/ai). */
  status?: GoalStatus;
  source: GoalSource;
};

export type SavedGoal = {
  id: string;
  label: string;
  status: GoalStatus;
  source: GoalSource;
  firstMentioned: Date;
  lastMentioned: Date;
  createdAt: Date;
};

const GOAL_SELECT = {
  id: true,
  label: true,
  status: true,
  source: true,
  firstMentioned: true,
  lastMentioned: true,
  createdAt: true,
} as const;

/**
 * Persist a new goal for the user. Never gated — a free user's goals still
 * record silently (mirroring checkins/summaries) so their history is
 * complete the moment they upgrade; the *reading* (listGoals) is what's paid.
 */
export async function saveGoal(
  userId: string,
  { label, status = "mentioned", source }: SaveGoalInput,
): Promise<SavedGoal> {
  const profileId = await resolveProfileId(userId);
  return prisma.goal.create({
    data: { profileId, label, status, source },
    select: GOAL_SELECT,
  });
}

/** The user's goals, most recent first, capped at MAX_GOALS_LIST_LIMIT. */
export async function listGoals(
  userId: string,
  limit: number = DEFAULT_GOALS_LIST_LIMIT,
): Promise<SavedGoal[]> {
  const profileId = await resolveProfileId(userId);
  return prisma.goal.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_GOALS_LIST_LIMIT),
    select: GOAL_SELECT,
  });
}

/**
 * Update a goal's status (and bump `lastMentioned` to now), scoped to the
 * owning user. Ownership is confirmed with a `findFirst({ where: { id,
 * userId } })` before the `update` — the same look-up-by-id-only-if-it's-
 * this-user's-row idiom as `getSession` in sessions.ts — so an id alone can
 * never touch another user's goal. Returns null when the goal doesn't exist
 * or isn't the user's.
 */
export async function updateGoalStatus(
  userId: string,
  id: string,
  status: GoalStatus,
): Promise<SavedGoal | null> {
  const profileId = await resolveProfileId(userId);
  const existing = await prisma.goal.findFirst({
    where: { id, profileId },
    select: { id: true },
  });
  if (!existing) return null;

  return prisma.goal.update({
    where: { id: existing.id },
    data: { status, lastMentioned: new Date() },
    select: GOAL_SELECT,
  });
}

/**
 * Delete a goal, scoped to the owning user via the same `findFirst({ id,
 * profileId })` ownership check as `updateGoalStatus`. Returns false when
 * the goal doesn't exist or isn't the user's, true on success.
 */
export async function deleteGoal(userId: string, id: string): Promise<boolean> {
  const profileId = await resolveProfileId(userId);
  const existing = await prisma.goal.findFirst({
    where: { id, profileId },
    select: { id: true },
  });
  if (!existing) return false;

  await prisma.goal.delete({ where: { id: existing.id } });
  return true;
}
