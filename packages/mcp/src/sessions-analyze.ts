import {
  DEFAULT_ANALYSIS_WINDOW_DAYS,
  analyzeSessions as analyzeSessionsQuery,
  type MoodStats,
  type SchoolBreakdown,
} from "@repo/db/queries";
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

export async function analyzeSessions(
  windowDays: number = DEFAULT_ANALYSIS_WINDOW_DAYS,
): Promise<SessionsAnalysis | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const analysis = await analyzeSessionsQuery(userId, windowDays);

  return { ...analysis, url: dashboardUrl() };
}
