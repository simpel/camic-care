import { prisma } from "../index";
import type { RatingPhase } from "../index";
import { resolveProfileId } from "./profile";

// Re-exported from ../constants (not redefined here) so the client-side
// rating card can import the same bounds without pulling in this module's
// top-level `prisma` import — same arrangement as the mood bounds.
export { MIN_DISTRESS, MAX_DISTRESS, relief } from "../constants";

export type PracticeRatingPhase = RatingPhase;

export type SavePracticeRatingInput = {
  /** The session thread being rated. Must be a `kind: session` thread owned by
   * the caller — both are re-checked here rather than trusted, because the id
   * arrives from a model tool call. */
  threadId: string;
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
 * Records one end of a session's distress reading.
 *
 * Upserted on `(threadId, phase)` rather than created, so a session that asks
 * twice — a resumed thread, a retried tool call, a person who corrects
 * themselves — updates the reading instead of stacking a second row that would
 * silently halve every average taken over it.
 *
 * Returns `null` when the thread isn't a session thread the caller owns. That's
 * the same posture `resolveTechniqueOffer` takes: an id that doesn't resolve
 * writes nothing and reports nothing, rather than throwing something a chat
 * turn would have to handle. Refusing on `kind` as well as ownership is what
 * keeps this off the main thread, where a distress reading would be a check-in
 * by another name — see `docs/decisions/checkin-vs-session.md`.
 */
export async function savePracticeRating(
  userId: string,
  { threadId, phase, distress, skipped }: SavePracticeRatingInput,
): Promise<SavedPracticeRating | null> {
  const profileId = await resolveProfileId(userId);

  const thread = await prisma.chatThread.findFirst({
    where: { id: threadId, profileId, kind: "session" },
    select: { id: true },
  });
  if (!thread) return null;

  // The DB enforces the same invariant (practice_rating_skipped_xor_distress),
  // so this normalisation is about never sending it a pair it would reject:
  // a declined reading has no number, and a number means it wasn't declined.
  const declined = skipped === true || distress === null || distress === undefined;
  const value = declined ? null : distress;

  return prisma.practiceRating.upsert({
    where: { threadId_phase: { threadId, phase } },
    create: { profileId, threadId, phase, distress: value, skipped: declined },
    update: { distress: value, skipped: declined },
    select: RATING_SELECT,
  });
}

/**
 * Both readings for one session, keyed by phase for the caller's convenience —
 * either or both may be absent, which is the normal state of a session still
 * in progress.
 *
 * Scoped by `profileId` so a thread id can't be used to read another person's
 * readings.
 */
export async function getSessionPracticeRatings(
  userId: string,
  threadId: string,
): Promise<{ pre: SavedPracticeRating | null; post: SavedPracticeRating | null }> {
  const profileId = await resolveProfileId(userId);
  const rows = await prisma.practiceRating.findMany({
    where: { threadId, profileId },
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
 * A profile's readings, newest first, with the technique each session was
 * running. Joined rather than denormalised onto the row: `ChatThread.techniqueId`
 * is the one source of truth for which technique a session ran (and is null for
 * a generic session), and it is already indexed for this join.
 *
 * This is the read behind "did that help" surfaces — displayed beside check-ins
 * and never folded into them.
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
      thread: { select: { techniqueId: true, technique: { select: { name: true } } } },
    },
  });
  return rows.map(({ thread, ...rating }) => ({
    ...rating,
    techniqueId: thread.techniqueId,
    techniqueName: thread.technique?.name ?? null,
  }));
}
