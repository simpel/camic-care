import {
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  listConversationSummaries as listConversationSummariesQuery,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { sessionUrlFor } from "./site-url";

export { DEFAULT_SUMMARY_LIMIT, MAX_SUMMARY_LIMIT };

export type ConversationSummaryListItem = {
  id: string;
  title: string;
  summary: string;
  createdAt: Date;
  url: string;
};

export type ListConversationSummariesResult = {
  paid: true;
  summaries: ConversationSummaryListItem[];
};

export async function listConversationSummaries(
  limit: number = DEFAULT_SUMMARY_LIMIT,
): Promise<ListConversationSummariesResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const summaries = await listConversationSummariesQuery(userId, limit);

  return {
    paid: true,
    summaries: summaries.map((summary) => ({ ...summary, url: sessionUrlFor(summary) })),
  };
}
