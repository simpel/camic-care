import {
  DEFAULT_RECENT_CHECKINS_LIMIT,
  MAX_CHECKINS_LIST_LIMIT,
  listRecentCheckins as listRecentCheckinsQuery,
  type SavedMoodCheckin,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { insightsUrl } from "./site-url";

export { DEFAULT_RECENT_CHECKINS_LIMIT, MAX_CHECKINS_LIST_LIMIT };

export type ListCheckinsResult = { checkins: SavedMoodCheckin[]; url: string };

/**
 * The user's most recent mood check-ins, newest first — rating, note, tags.
 * For the shape of the trend rather than individual entries, see
 * checkins_trend.
 */
export async function listCheckins(
  limit: number = DEFAULT_RECENT_CHECKINS_LIMIT,
): Promise<ListCheckinsResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const checkins = await listRecentCheckinsQuery(userId, limit);
  return { checkins, url: insightsUrl() };
}
