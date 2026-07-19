import { prisma } from "@repo/db";
import { requestContext } from "./request-context";
import { sessionUrl } from "./site-url";

export type SaveConversationSummaryInput = {
  title: string;
  summary: string;
};

export type SavedConversationSummary = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
  url: string;
};

export async function saveConversationSummary({
  title,
  summary,
}: SaveConversationSummaryInput): Promise<SavedConversationSummary | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const saved = await prisma.conversationSummary.create({
    data: { userId, title, summary },
    select: { id: true, title: true, summary: true, createdAt: true },
  });

  return { ...saved, url: sessionUrl(saved.id) };
}
