import { prisma } from "../index";

/**
 * Translate a Better Auth `User.id` into its durable `Profile.id`.
 *
 * All user-owned data hangs off `Profile`, not `User` (see
 * docs/decisions/profile-vs-user.md), but callers still speak in terms of the
 * session's `userId`. This is the single boundary that maps one to the other,
 * so the query layer can keep its `userId`-shaped public signatures while
 * every read/write is scoped by `profileId` underneath.
 *
 * Throws when the user doesn't exist: a caller holding a `userId` whose row is
 * gone is an auth/data-integrity bug, not a normal "no rows" outcome, and
 * silently returning empty would hide it.
 */
export async function resolveProfileId(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { profileId: true },
  });
  if (!user) {
    throw new Error(`resolveProfileId: no user found for id "${userId}"`);
  }
  return user.profileId;
}
