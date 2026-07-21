import {
  INSIGHT_LEARN_SLUGS,
  getInsight,
  type EffectivenessInsight,
  type PatternsInsight,
  type ThemesInsight,
} from "@repo/ai/insights";
import { getEntitlements } from "@repo/billing";
import { requestContext } from "./request-context";
import { insightsUrl, pricingUrl } from "./site-url";

export const DEFAULT_INSIGHTS_WINDOW_DAYS = 90;
export const MAX_INSIGHTS_WINDOW_DAYS = 365;

type InsightSlice<T> = {
  payload: T;
  computedAt: string;
  stale: boolean;
} | null;

export type DeepInsights = {
  paid: true;
  windowDays: number;
  themes: InsightSlice<ThemesInsight>;
  effectiveness: InsightSlice<EffectivenessInsight>;
  patterns: InsightSlice<PatternsInsight>;
  learnSlugs: typeof INSIGHT_LEARN_SLUGS;
  dashboardUrl: string;
};

export type InsightsUpsell = {
  paid: false;
  message: string;
};

export type GetDeepInsightsResult = DeepInsights | InsightsUpsell | null;

function toSlice<T>(result: { payload: T; computedAt: Date; stale: boolean } | null): InsightSlice<T> {
  if (!result) return null;
  return { payload: result.payload, computedAt: result.computedAt.toISOString(), stale: result.stale };
}

/**
 * Returns `null` for an unauthenticated request (mirrors the other tools'
 * "no authenticated user" convention, handled by the caller in server.ts),
 * an upsell message for a free-plan user, or the full themes/effectiveness/
 * patterns payload for a paid one.
 */
export async function getDeepInsights(
  windowDays: number = DEFAULT_INSIGHTS_WINDOW_DAYS,
): Promise<GetDeepInsightsResult> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const entitlements = await getEntitlements(userId);
  if (!entitlements.paid) {
    return {
      paid: false,
      message:
        "Deep insights are part of the paid Deep Analytics plan and aren't included on " +
        "the Free plan. They cover three things: recurring themes with a weekly " +
        "emotional-trajectory tone score, which techniques' usage tends to line up with " +
        "a better mood in the 48 hours after (grounded in this user's own check-ins, " +
        "honest about small sample sizes), and weekday/time-of-day mood patterns plus " +
        "recurring triggers and self-stated goals, with a supportive heads-up if the " +
        `last week looks like a meaningful dip. Upgrade at ${pricingUrl()} to unlock ` +
        "them — every other tool here (techniques, sessions, mood check-ins, " +
        "sessions_analyze) stays available on the Free plan either way.",
    };
  }

  const [themes, effectiveness, patterns] = await Promise.all([
    getInsight(userId, "themes", windowDays),
    getInsight(userId, "effectiveness", windowDays),
    getInsight(userId, "patterns", windowDays),
  ]);

  return {
    paid: true,
    windowDays,
    themes: toSlice(themes),
    effectiveness: toSlice(effectiveness),
    patterns: toSlice(patterns),
    learnSlugs: INSIGHT_LEARN_SLUGS,
    dashboardUrl: insightsUrl(),
  };
}
