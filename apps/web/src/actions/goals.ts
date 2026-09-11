"use server";

import { deleteGoal } from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";

export type DeleteGoalResult = { ok: true } | { ok: false; error: string };

/**
 * Server action to delete a goal directly from the database,
 * scoped to the signed-in user's profile.
 */
export async function deleteGoalAction(id: string): Promise<DeleteGoalResult> {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return { ok: false, error: "unauthorized" };
  }

  const success = await deleteGoal(access.session.user.id, id);
  if (!success) {
    return { ok: false, error: "Goal not found" };
  }

  return { ok: true };
}
