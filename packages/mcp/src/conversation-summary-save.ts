import { prisma } from "@repo/db";
import { requestContext } from "./request-context";

export type SaveConversationSummaryInput = {
  title: string;
  summary: string;
};

export type SavedConversationSummary = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
};

export async function saveConversationSummary({
  title,
  summary,
}: SaveConversationSummaryInput): Promise<SavedConversationSummary | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  return prisma.conversationSummary.create({
    data: { userId, title, summary },
    select: { id: true, title: true, summary: true, createdAt: true },
  });
}
