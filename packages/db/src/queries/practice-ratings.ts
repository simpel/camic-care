import { prisma } from "../index";
import type { RatingPhase } from "../index";
import { resolveProfileId } from "./profile";

// Re-exported from ../constants (not redefined here) so the client-side
// rating card can import the same bounds without pulling in this module's
// top-level `prisma` import — same arrangement as the mood bounds.
export { MIN_DISTRESS, MAX_DISTRESS, relief } from "../constants";

export type PracticeRatingPhase = RatingPhase;

export type SavePracticeRatingInput = {
  threadId: string;
  techniqueId?: string | null;
  phase: RatingPhase;
  /** 0-10, higher is worse. Omit (or pass null) together with `skipped: true`
   * when the person declined. */
  distress?: number | null;
  skipped?: boolean;
};

export type SavedPracticeRating = {
  id: string;
  phase: RatingPhase;
  distress: number | null;
  skipped: boolean;
  createdAt: Date;
};

const RATING_SELECT = {
  id: true,
  phase: true,
  distress: true,
  skipped: true,
  createdAt: true,
} as const;

/**
 * Records one end of a practice skill's distress reading.
 */
export async function savePracticeRating(
  userId: string,
  { threadId, techniqueId, phase, distress, skipped }: SavePracticeRatingInput,
): Promise<SavedPracticeRating | null> {
  const profileId = await resolveProfileId(userId);

  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, profileId },
    select: { id: true },
  });
  if (!thread) return null;

  // The DB enforces the same invariant (practice_rating_skipped_xor_distress),
  // so this normalisation is about never sending it a pair it would reject:
  // a declined reading has no number, and a number means it wasn't declined.
  const declined = skipped === true || distress === null || distress === undefined;
  const value = declined ? null : distress;

  return prisma.practiceRating.create({
    data: { profileId, threadId, techniqueId: techniqueId ?? null, phase, distress: value, skipped: declined },
    select: RATING_SELECT,
  });
}

/**
 * Both readings for one session, keyed by phase for the caller's convenience.
 */
export async function getSessionPracticeRatings(
  userId: string,
  threadId: string,
): Promise<{ pre: SavedPracticeRating | null; post: SavedPracticeRating | null }> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.practiceRating.findMany({
    where: { threadId, profileId },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: RATING_SELECT,
  });
  return {
    pre: rows.find((r) => r.phase === "pre") ?? null,
    post: rows.find((r) => r.phase === "post") ?? null,
  };
}

/** Upper bound on the history read below, mirroring `MAX_CHECKINS_LIST_LIMIT`. */
export const MAX_PRACTICE_RATINGS_LIMIT = 200;

export type PracticeRatingWithThread = SavedPracticeRating & {
  threadId: string;
  techniqueId: string | null;
  techniqueName: string | null;
};

/**
 * A profile's readings, newest first, with the technique each practice was
 * running.
 */
export async function listPracticeRatings(
  userId: string,
  limit: number = MAX_PRACTICE_RATINGS_LIMIT,
): Promise<PracticeRatingWithThread[]> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.practiceRating.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_PRACTICE_RATINGS_LIMIT),
    select: {
      ...RATING_SELECT,
      threadId: true,
      techniqueId: true,
      technique: { select: { name: true } },
    },
  });
  return rows.map(({ technique, ...rating }) => ({
    ...rating,
    techniqueId: rating.techniqueId,
    techniqueName: technique?.name ?? null,
  }));
}
