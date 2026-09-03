import { revertToPreviousPolicy } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Rolls back to the previously retired policy.
 *
 * The stop button, and the reason nothing about the product depends on the
 * learner working: a policy that turns out to behave badly is one click from
 * out of service, and the version it rolls back to is still there because a
 * `PolicyVersion` is retired rather than deleted.
 *
 * The policy coming out is marked `reverted`, not `retired` — "a human stopped
 * this" and "this was superseded" are different facts about the same row, and
 * only one of them is a reason to distrust the next candidate that looks like
 * it.
 *
 * Deliberately separate from `PolicyConfig.learningEnabled`, which freezes
 * *promotion* without changing what is being served. Both exist because they
 * answer different questions: "stop changing" and "undo this change".
 */
export async function POST() {
  let adminUserId: string;
  try {
    adminUserId = (await requireAdmin()).user.id;
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  const restored = await revertToPreviousPolicy(new Date());
  if (!restored) {
    return Response.json(
      { error: "Nothing to revert to — no retired policy version" },
      { status: 409 },
    );
  }

  console.log(`[admin/policy/revert] reverted to ${restored} by ${adminUserId}`);
  return Response.json({ activated: restored });
}
