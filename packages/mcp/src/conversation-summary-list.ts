import {
  DEFAULT_SUMMARY_LIMIT,
  MAX_SUMMARY_LIMIT,
  listConversationSummaries as listConversationSummariesQuery,
} from "@repo/db/queries";
import { canAccessFeature } from "@repo/billing";
import { paidMemoryUpsellMessage } from "./paid-gate";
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

export type ListConversationSummariesResult =
  | { paid: false; message: string }
  | { paid: true; summaries: ConversationSummaryListItem[] };

export async function listConversationSummaries(
  limit: number = DEFAULT_SUMMARY_LIMIT,
): Promise<ListConversationSummariesResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  if (!(await canAccessFeature(userId, "memory"))) {
    return { paid: false, message: paidMemoryUpsellMessage("Recalling past conversations") };
  }

  const summaries = await listConversationSummariesQuery(userId, limit);

  return {
    paid: true,
    summaries: summaries.map((summary) => ({ ...summary, url: sessionUrl(summary.id) })),
  };
}
