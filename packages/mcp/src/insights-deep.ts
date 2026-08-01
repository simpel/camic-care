import {
  INSIGHT_LEARN_SLUGS,
  getInsight,
  type EffectivenessInsight,
  type PatternsInsight,
  type ThemesInsight,
} from "@repo/ai/insights";
import { getEntitlements } from "@repo/billing";
import { outOfCreditsMessage } from "./paid-gate";
import { requestContext } from "./request-context";
import { insightsUrl } from "./site-url";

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
 * an out-of-credits message if this account has none left this period, or
 * the full themes/effectiveness/patterns payload otherwise. Every user can
 * access this tool — the gate here is credits, not tier, since computing
 * insights costs LLM tokens.
 */
export async function getDeepInsights(
  windowDays: number = DEFAULT_INSIGHTS_WINDOW_DAYS,
): Promise<GetDeepInsightsResult> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const entitlements = await getEntitlements(userId);
  if (!entitlements.canUseLlm) {
    return {
      paid: false,
      message: outOfCreditsMessage("Deep insights"),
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
