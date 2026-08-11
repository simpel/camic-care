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
 * There's no free/paid feature split — every user's goals persist and are
 * listable immediately (see `@repo/mcp/CLAUDE.md`).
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
