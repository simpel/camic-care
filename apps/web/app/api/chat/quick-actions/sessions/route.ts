import { NextResponse } from "next/server";
import { listUnifiedSessions, MAX_UNIFIED_SESSIONS } from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";

/**
 * The `sessions_history` chat tool's listing output, fetched directly for the
 * header nav's "Sessions" click (see header-nav-actions.ts) instead of
 * sending a message through the model — same shape as `packages/ai/src/
 * chat/tools.ts`'s `sessions_history` listing (a plain array, not wrapped in an
 * object) so ChatClient's synthetic `tool-sessions_history` part renders
 * through the same `SessionsListCard` either way.
 */
export async function GET() {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const sessions = await listUnifiedSessions(access.session.user.id, MAX_UNIFIED_SESSIONS);
  return NextResponse.json(
    sessions.map((s) => ({
      id: s.id,
      title: s.title,
      createdAt: s.date.toISOString(),
      status: s.status,
      technique: s.technique,
      url: `/sessions/${s.slug ?? s.id}`,
    })),
  );
}
