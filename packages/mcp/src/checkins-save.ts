import {
  MAX_MOOD_RATING,
  MIN_MOOD_RATING,
  saveMoodCheckin as saveMoodCheckinQuery,
  type SaveMoodCheckinInput,
} from "@repo/db/queries";
import { canAccessFeature } from "@repo/billing";
import { paidUpsellMessage } from "./paid-gate";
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

export type SaveMoodCheckinResult =
  | { paid: false; message: string }
  | { paid: true; checkin: SavedMoodCheckin };

export async function saveMoodCheckin({
  rating,
  note,
}: SaveMoodCheckinInput): Promise<SaveMoodCheckinResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  // Mood tracking is paid — a free user's check-in is an upgrade trigger,
  // not a silent save.
  if (!(await canAccessFeature(userId, "checkins"))) {
    return { paid: false, message: paidUpsellMessage("Mood check-ins") };
  }

  const saved = await saveMoodCheckinQuery(userId, { rating, note });

  return { paid: true, checkin: { ...saved, url: dashboardUrl() } };
}
