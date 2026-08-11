import { saveProfileFacts as saveProfileFactsQuery, type ProfileFactsInput } from "@repo/db/queries";
import { requestContext } from "./request-context";

export type { ProfileFactsInput };

export type SaveProfileFactsResult = { saved: string[] };

/**
 * Patch structured facts about the user (name, birth year, pronouns,
 * occupation) — the same write chat's `profile_save` tool makes. Only the
 * fields actually passed are touched; omit a field rather than guessing.
 */
export async function saveProfileFacts(
  facts: ProfileFactsInput,
): Promise<SaveProfileFactsResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  await saveProfileFactsQuery(userId, facts);
  return { saved: Object.keys(facts) };
}
