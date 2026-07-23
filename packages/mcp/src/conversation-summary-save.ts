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

/**
 * The write is never gated: a free user's summaries still persist silently
 * so their history is complete the moment they upgrade. Memory *recall* (the
 * benefit) stays paid — recall_conversation_summaries and the session reads
 * are what's gated, not this save.
 */
export async function saveConversationSummary({
  title,
  summary,
}: SaveConversationSummaryInput): Promise<SavedConversationSummary | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const saved = await saveConversationSummaryQuery(userId, { title, summary });

  return { ...saved, url: sessionUrl(saved.id, saved.slug) };
}
