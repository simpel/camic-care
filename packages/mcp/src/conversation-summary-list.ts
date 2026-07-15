import { prisma } from "@repo/db";
import { requestContext } from "./request-context";

export const DEFAULT_SUMMARY_LIMIT = 5;
export const MAX_SUMMARY_LIMIT = 20;

export type ConversationSummaryListItem = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
};

export async function listConversationSummaries(
  limit: number = DEFAULT_SUMMARY_LIMIT,
): Promise<ConversationSummaryListItem[] | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  return prisma.conversationSummary.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, MAX_SUMMARY_LIMIT),
    select: { id: true, title: true, summary: true, createdAt: true },
  });
}
