import {
  saveGoal as saveGoalQuery,
  type GoalSource,
  type GoalStatus,
} from "@repo/db/queries";
import { requestContext } from "./request-context";
import { goalsUrl } from "./site-url";

export type { GoalStatus };

export type SavedGoal = {
  id: string;
  label: string;
  status: GoalStatus;
  source: GoalSource;
  firstMentioned: Date;
  lastMentioned: Date;
  createdAt: Date;
  url: string;
};

/**
 * The write is never gated: a free user's goals still persist silently so
 * their history is complete the moment they upgrade. Goal *tracking* (the
 * benefit) stays paid — the goals list read (goals-list.ts) is what's gated,
 * not this save.
 *
 * `source` is always "extracted" here: a goals_save tool call is inherently
 * the assistant offering to persist something surfaced in conversation, not
 * the user typing it into a form (which would be "manual").
 */
export async function saveGoal({
  label,
  status,
}: {
  label: string;
  status?: GoalStatus;
}): Promise<SavedGoal | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const saved = await saveGoalQuery(userId, { label, status, source: "extracted" });

  return { ...saved, url: goalsUrl() };
}
