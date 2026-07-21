import {
  MAX_MOOD_RATING,
  MIN_MOOD_RATING,
  saveMoodCheckin as saveMoodCheckinQuery,
  type SaveMoodCheckinInput,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { dashboardUrl } from "./site-url";

export { MAX_MOOD_RATING, MIN_MOOD_RATING };
export type { SaveMoodCheckinInput };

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

  const saved = await saveMoodCheckinQuery(userId, { rating, note });

  return { ...saved, url: dashboardUrl() };
}
