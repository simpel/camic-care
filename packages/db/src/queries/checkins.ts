import { prisma, type CheckinTag } from "../index";

export type { CheckinTag };

export const MIN_MOOD_RATING = 1;
export const MAX_MOOD_RATING = 5;

/** Shared source of truth for the optional check-in tag options, so the
 * chat tool's zod enum and the MCP tool's zod enum can't drift apart —
 * both derive their z.enum(...) list from this array. */
export const CHECKIN_TAGS = ["sleep", "social", "work_stress", "physical_symptoms"] as const;

export type SaveMoodCheckinInput = {
  rating: number;
  note?: string;
  tags?: CheckinTag[];
};

export type SavedMoodCheckin = {
  id: string;
  rating: number;
  note: string | null;
  tags: CheckinTag[];
  createdAt: Date;
};

export async function saveMoodCheckin(
  userId: string,
  { rating, note, tags }: SaveMoodCheckinInput,
): Promise<SavedMoodCheckin> {
  return prisma.moodCheckin.create({
    data: { userId, rating, note: note ?? null, tags: tags ?? [] },
    select: { id: true, rating: true, note: true, tags: true, createdAt: true },
  });
}
