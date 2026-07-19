import { prisma } from "@repo/db";
import { requestContext } from "./request-context";
import { sessionUrl } from "./site-url";

export const DEFAULT_SUMMARY_LIMIT = 5;
export const MAX_SUMMARY_LIMIT = 20;

export type ConversationSummaryListItem = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
  url: string;
};

export async function listConversationSummaries(
  limit: number = DEFAULT_SUMMARY_LIMIT,
): Promise<ConversationSummaryListItem[] | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const summaries = await prisma.conversationSummary.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_SUMMARY_LIMIT),
    select: { id: true, title: true, summary: true, createdAt: true },
  });

  return summaries.map((summary) => ({ ...summary, url: sessionUrl(summary.id) }));
}
