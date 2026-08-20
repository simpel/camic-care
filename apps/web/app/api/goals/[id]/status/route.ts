import { NextResponse } from "next/server";
import { updateGoalStatus, type GoalStatus } from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";

const GOAL_STATUSES: GoalStatus[] = ["mentioned", "progressing", "achieved"];

function isGoalStatus(value: unknown): value is GoalStatus {
  return typeof value === "string" && (GOAL_STATUSES as string[]).includes(value);
}

/**
 * Direct mutation for the goals card's status ToggleGroup (save-on-blur
 * style — fires immediately on click, toasted, no model round-trip). Unlike
 * goals_manage (the chat tool) or goals_update_status (MCP), this is a plain client write:
 * the toggle isn't asking the model to interpret anything.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await req.json();

  if (!isGoalStatus(body.status)) {
    return NextResponse.json(
      { error: `status must be one of: ${GOAL_STATUSES.join(", ")}` },
      { status: 400 },
    );
  }

  const updated = await updateGoalStatus(access.session.user.id, id, body.status);
  if (!updated) {
    return NextResponse.json({ error: "Goal not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...updated,
    firstMentioned: updated.firstMentioned.toISOString(),
    lastMentioned: updated.lastMentioned.toISOString(),
    createdAt: updated.createdAt.toISOString(),
  });
}
