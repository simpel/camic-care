import {
  DEFAULT_ANALYSIS_WINDOW_DAYS,
  analyzeSessions as analyzeSessionsQuery,
  type MoodStats,
  type SchoolBreakdown,
} from "@repo/db/queries";
import { canAccessFeature } from "@repo/billing";
import { paidMemoryUpsellMessage } from "./paid-gate";
import { requestContext } from "./request-context";
import { dashboardUrl } from "./site-url";

export { DEFAULT_ANALYSIS_WINDOW_DAYS };
export type { MoodStats, SchoolBreakdown };

export type SessionsAnalysis = {
  windowDays: number;
  totalConversationSummaries: number;
  totalTechniqueUsages: number;
  schoolBreakdown: SchoolBreakdown[];
  mostUsedSchool: string | null;
  trend: "up" | "down" | "steady" | "new";
  mood: MoodStats;
  url: string;
};

export type AnalyzeSessionsResult =
  | { paid: false; message: string }
  | { paid: true; analysis: SessionsAnalysis };

export async function analyzeSessions(
  windowDays: number = DEFAULT_ANALYSIS_WINDOW_DAYS,
): Promise<AnalyzeSessionsResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  if (!(await canAccessFeature(userId, "sessionAnalysis"))) {
    return { paid: false, message: paidMemoryUpsellMessage("Session analysis") };
  }

  const analysis = await analyzeSessionsQuery(userId, windowDays);

  return { paid: true, analysis: { ...analysis, url: dashboardUrl() } };
}
