import {
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  listConversationSummaries as listConversationSummariesQuery,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { sessionUrl } from "./site-url";

export { DEFAULT_SUMMARY_LIMIT, MAX_SUMMARY_LIMIT };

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

  const summaries = await listConversationSummariesQuery(userId, limit);

  return summaries.map((summary) => ({ ...summary, url: sessionUrl(summary.id) }));
}
