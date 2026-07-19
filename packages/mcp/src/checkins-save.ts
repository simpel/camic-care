import { prisma } from "@repo/db";
import { requestContext } from "./request-context";
import { dashboardUrl } from "./site-url";

export const MIN_MOOD_RATING = 1;
export const MAX_MOOD_RATING = 5;

export type SaveMoodCheckinInput = {
  rating: number;
  note?: string;
};

export type SavedMoodCheckin = {
  id: string;
  rating: number;
  note: string | null;
  createdAt: Date;
  url: string;
};

export async function saveMoodCheckin({
  rating,
  note,
}: SaveMoodCheckinInput): Promise<SavedMoodCheckin | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const saved = await prisma.moodCheckin.create({
    data: { userId, rating, note: note ?? null },
    select: { id: true, rating: true, note: true, createdAt: true },
  });

  return { ...saved, url: dashboardUrl() };
}
