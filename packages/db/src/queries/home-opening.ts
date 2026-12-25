import { prisma, type Prisma } from "../index";
import { resolveProfileId } from "./profile";

export type StoredHomeOpening = {
  day: string;
  sourceKey: string;
  /** Validated by @repo/ai/chat, which owns the shape. */
  content: unknown;
  generated: boolean;
};

export async function getHomeOpening(userId: string): Promise<StoredHomeOpening | null> {
  const profileId = await resolveProfileId(userId);
  return prisma.homeOpening.findUnique({
    where: { profileId },
    select: { day: true, sourceKey: true, content: true, generated: true },
  });
}

export async function saveHomeOpening(
  userId: string,
  opening: Omit<StoredHomeOpening, "content"> & { content: Prisma.InputJsonValue },
): Promise<void> {
  const profileId = await resolveProfileId(userId);
  await prisma.homeOpening.upsert({
    where: { profileId },
    create: { profileId, ...opening },
    update: opening,
  });
}

/**
 * What the opening was written from, as an opaque string: the newest check-in
 * and the newest finished session. When it changes there is something new to
 * say; when it does not, yesterday's words still hold for the rest of the day.
 */
export async function getOpeningSourceKey(userId: string): Promise<string> {
  const profileId = await resolveProfileId(userId);
  const [checkin, session] = await Promise.all([
    prisma.moodCheckin.findFirst({
      where: { profileId },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    }),
    prisma.practiceSession.findFirst({
      where: { profileId, status: "completed" },
      orderBy: { completedAt: "desc" },
      select: { id: true },
    }),
  ]);
  return `${checkin?.id ?? "-"}:${session?.id ?? "-"}`;
}

/**
 * Puts the opening someone is replying to into the main chat, just above their
 * reply, so the conversation reads back in order and the assistant sees what is
 * being answered. An opening nobody replies to is never stored there.
 *
 * It begins a new topic: opening the app again is a fresh start. Idempotent on
 * `id`.
 */
export async function recordOpeningInThread(input: {
  threadId: string;
  id: string;
  parts: Prisma.InputJsonValue;
  at: Date;
}): Promise<void> {
  await prisma.chatMessage.createMany({
    data: [
      {
        id: input.id,
        threadId: input.threadId,
        role: "assistant",
        parts: input.parts,
        topicShift: true,
        createdAt: input.at,
      },
    ],
    skipDuplicates: true,
  });
}
