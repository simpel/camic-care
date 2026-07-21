import {
  saveConversationSummary as saveConversationSummaryQuery,
  type SaveConversationSummaryInput,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { sessionUrl } from "./site-url";

export type { SaveConversationSummaryInput };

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

  const saved = await saveConversationSummaryQuery(userId, { title, summary });

  return { ...saved, url: sessionUrl(saved.id) };
}
