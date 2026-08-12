import { deleteGoal as deleteGoalQuery } from "@repo/db/queries";
import { requestContext } from "./request-context";

/**
 * Delete a goal by id, scoped to the caller via `deleteGoal`'s ownership
 * check. Returns null when unauthenticated; otherwise true (deleted) or
 * false (not found / not owned).
 */
export async function deleteGoal({ id }: { id: string }): Promise<boolean | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  return deleteGoalQuery(userId, id);
}
