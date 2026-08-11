import {
  DEFAULT_REPORTS_LIST_LIMIT,
  MAX_REPORTS_LIST_LIMIT,
  listNarrativeReports as listNarrativeReportsQuery,
  type NarrativeReportListItem,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { insightsUrl } from "./site-url";

export { DEFAULT_REPORTS_LIST_LIMIT, MAX_REPORTS_LIST_LIMIT };

export type ListReportsResult = { reports: NarrativeReportListItem[]; url: string };

/**
 * The user's already-generated, already-emailed progress reports, newest
 * period first. Read-only — never generates a report; those come from the
 * daily reports cron on the user's own cadence preference.
 */
export async function listReports(
  limit: number = DEFAULT_REPORTS_LIST_LIMIT,
): Promise<ListReportsResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const reports = await listNarrativeReportsQuery(userId, limit);
  return { reports, url: insightsUrl() };
}
