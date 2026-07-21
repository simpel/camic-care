import { prisma } from "../index";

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
};

export async function saveMoodCheckin(
  userId: string,
  { rating, note }: SaveMoodCheckinInput,
): Promise<SavedMoodCheckin> {
  return prisma.moodCheckin.create({
    data: { userId, rating, note: note ?? null },
    select: { id: true, rating: true, note: true, createdAt: true },
  });
}
