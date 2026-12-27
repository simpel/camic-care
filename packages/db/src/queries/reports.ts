import { prisma } from "../index";
import { resolveProfileId } from "./profile";

export const DEFAULT_REPORTS_LIST_LIMIT = 5;
export const MAX_REPORTS_LIST_LIMIT = 20;

/**
 * One already-generated progress report. Deliberately without
 * `bodyMarkdown` — the list is a "what has been sent" index, and a report
 * body is several paragraphs of markdown that would blow up both the tool
 * result and the model's context if every row carried one.
 */
export type NarrativeReportListItem = {
  id: string;
  /** "weekly" | "monthly" — a plain String column, see ReportPreference. */
  cadence: string;
  periodStart: Date;
  periodEnd: Date;
  subject: string | null;
  sentAt: Date | null;
  createdAt: Date;
};

/**
 * The user's generated progress reports, newest period first.
 *
 * Read-only over what the reports cron (`app/api/cron/reports/route.tsx`)
 * has already produced — nothing here triggers generation. That cron claims
 * a row *before* it generates, so a row whose `bodyMarkdown` is still null
 * is an in-flight (or abandoned) claim rather than a report the user has;
 * those are filtered out so the list only ever shows reports that exist.
 */
export async function listNarrativeReports(
  userId: string,
  limit: number = DEFAULT_REPORTS_LIST_LIMIT,
): Promise<NarrativeReportListItem[]> {
  const profileId = await resolveProfileId(userId);
  return prisma.narrativeReport.findMany({
    where: { profileId, bodyMarkdown: { not: null } },
    orderBy: { periodStart: "desc" },
    take: Math.min(Math.max(limit, 1), MAX_REPORTS_LIST_LIMIT),
    select: {
      id: true,
      cadence: true,
      periodStart: true,
      periodEnd: true,
      subject: true,
      sentAt: true,
      createdAt: true,
    },
  });
}
