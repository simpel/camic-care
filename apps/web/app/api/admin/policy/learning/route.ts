import { refreshDecisionConfig } from "@repo/ai";
import { setLearningEnabled } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Toggles `PolicyConfig.learningEnabled`.
 *
 * Turns automatic promotion of candidate policies on or off.
 * Updates `PolicyConfig`, records the acting admin user in `updatedBy`,
 * and refreshes the in-process decision config cache immediately.
 */
export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { enabled } = (body ?? {}) as { enabled?: unknown };
  if (typeof enabled !== "boolean") {
    return Response.json({ error: "enabled (boolean) is required" }, { status: 400 });
  }

  const policy = await setLearningEnabled(enabled, adminUserId);
  await refreshDecisionConfig();

  return Response.json({
    learningEnabled: policy.learningEnabled,
    version: policy.version,
  });
}
