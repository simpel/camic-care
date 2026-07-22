import {
  saveConversationSummary as saveConversationSummaryQuery,
  type SaveConversationSummaryInput,
} from "@repo/db/queries";
import { canAccessFeature } from "@repo/billing";
import { paidUpsellMessage } from "./paid-gate";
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

export type SaveConversationSummaryResult =
  | { paid: false; message: string }
  | { paid: true; summary: SavedConversationSummary };

export async function saveConversationSummary({
  title,
  summary,
}: SaveConversationSummaryInput): Promise<SaveConversationSummaryResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  // Persistent memory is paid — a free user's save is an upgrade trigger,
  // not a silent write.
  if (!(await canAccessFeature(userId, "memory"))) {
    return { paid: false, message: paidUpsellMessage("Saving a conversation to memory") };
  }

  const saved = await saveConversationSummaryQuery(userId, { title, summary });

  return { paid: true, summary: { ...saved, url: sessionUrl(saved.id) } };
}
