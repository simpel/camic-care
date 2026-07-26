import {
  MAX_MOOD_RATING,
  MIN_MOOD_RATING,
  saveMoodCheckin as saveMoodCheckinQuery,
  type SaveMoodCheckinInput,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { insightsUrl } from "./site-url";

export { MAX_MOOD_RATING, MIN_MOOD_RATING };
export type { SaveMoodCheckinInput };

export type SavedMoodCheckin = {
  id: string;
  rating: number;
  note: string | null;
  tags: string[];
  createdAt: Date;
  url: string;
};

/**
 * The write is never gated: a free user's check-ins still persist silently
 * so their history is complete the moment they upgrade. Mood *tracking* (the
 * benefit) stays paid — the dashboard/analysis reads are what's gated, not
 * this save.
 */
export async function saveMoodCheckin({
  rating,
  note,
  tags,
}: SaveMoodCheckinInput): Promise<SavedMoodCheckin | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const saved = await saveMoodCheckinQuery(userId, { rating, note, tags });

  return { ...saved, url: insightsUrl() };
}
