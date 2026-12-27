import { getCachedInsightWithMeta, type InsightKind } from "@repo/ai/insights";
import { requestContext } from "./request-context";
import { insightsUrl } from "./site-url";

export type GetInsightToolResult =
  | { kind: InsightKind; empty: true; url: string }
  | { kind: InsightKind; empty: false; payload: unknown; computedAt: string; stale: boolean; url: string };

/**
 * One cached insight kind — pure read, never computes. Mirrors chat's
 * `insights_get` tool exactly (`packages/ai/src/chat/tools.ts`): same
 * source function, same output shape, so the two surfaces agree on what
 * "themes"/"effectiveness"/"patterns" look like. Freshness comes from the
 * daily insights-refresh cron, not from this call — an empty or `stale`
 * result is normal, not an error.
 */
export async function getInsight(kind: InsightKind): Promise<GetInsightToolResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const result = await getCachedInsightWithMeta(userId, kind);
  if (!result) {
    return { kind, empty: true, url: insightsUrl() };
  }
  return {
    kind,
    empty: false,
    payload: result.payload,
    computedAt: result.computedAt.toISOString(),
    stale: result.stale,
    url: insightsUrl(),
  };
}
