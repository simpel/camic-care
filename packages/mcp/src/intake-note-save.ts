import {
  saveIntakeNote as saveIntakeNoteQuery,
  getCoveredIntakeTopics,
} from "@repo/db/queries";
import { isIntakeComplete, remainingIntakeTopics } from "@repo/ai/chat/intake-topics";
import { requestContext } from "./request-context";

export type SaveIntakeNoteResult = {
  saved: string;
  remaining: string[];
  readyToComplete: boolean;
};

/**
 * Record what the user has said about one intake topic — the same write
 * chat's `intake_note_save` tool makes. Saving a topic again replaces what's
 * there rather than appending, same as the chat tool and the /account/about-you
 * page's own edit form.
 */
export async function saveIntakeNote(
  topic: string,
  content: string,
): Promise<SaveIntakeNoteResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  await saveIntakeNoteQuery(userId, { topic, content, source: "model" });
  const covered = await getCoveredIntakeTopics(userId);
  return {
    saved: topic,
    remaining: remainingIntakeTopics(covered).map((t) => t.slug),
    readyToComplete: isIntakeComplete(covered),
  };
}
