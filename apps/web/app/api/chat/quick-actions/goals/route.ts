import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { listGoals } from "@repo/db/queries";
import { auth } from "@/lib/auth";

/**
 * The `goals_list` chat tool's own output, fetched directly for the
 * composer's "Goals" quick action (see quick-action-cards.tsx) instead of
 * sending a message through the model — same shape as
 * @repo/ai/chat's tools.ts so ChatClient's synthetic tool-goals_list part
 * renders through the same GoalsCard either way.
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const goals = await listGoals(session.user.id);
  return NextResponse.json({
    goals: goals.map((g) => ({
      ...g,
      firstMentioned: g.firstMentioned.toISOString(),
      lastMentioned: g.lastMentioned.toISOString(),
      createdAt: g.createdAt.toISOString(),
    })),
  });
}
