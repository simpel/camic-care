import {
  DEFAULT_CHECKIN_TREND_WINDOW_DAYS,
  MAX_CHECKIN_TREND_WINDOW_DAYS,
  getCheckinTrend as getCheckinTrendQuery,
  type CheckinTrend,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { insightsUrl } from "./site-url";

export { DEFAULT_CHECKIN_TREND_WINDOW_DAYS, MAX_CHECKIN_TREND_WINDOW_DAYS };

export type CheckinTrendResult = CheckinTrend & { url: string };

/**
 * How the user's mood has moved over a window: average, direction against
 * the window before it, and a per-day series.
 */
export async function getCheckinTrend(
  windowDays: number = DEFAULT_CHECKIN_TREND_WINDOW_DAYS,
): Promise<CheckinTrendResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const trend = await getCheckinTrendQuery(userId, windowDays);
  return { ...trend, url: insightsUrl() };
}
