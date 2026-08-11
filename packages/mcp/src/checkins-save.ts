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

/** There's no free/paid feature split — every user's check-ins persist and
 * are readable back immediately (see `@repo/mcp/CLAUDE.md`). */
export async function saveMoodCheckin({
  rating,
  note,
  tags,
}: SaveMoodCheckinInput): Promise<SavedMoodCheckin | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const saved = await saveMoodCheckinQuery(userId, { rating, note, tags, source: "mcp" });

  return { ...saved, url: insightsUrl() };
}
