import { NextResponse } from "next/server";
import { notFoundResponse, requireApiUser } from "@/lib/api-route";
import { loadSessionView } from "@/src/features/sessions/session-view";

/** One session, for the side panel. The page loads the same thing itself. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireApiUser();
  if (!user.ok) return user.response;
  const { id } = await params;
  const session = await loadSessionView(user.userId, id);
  return session ? NextResponse.json(session) : notFoundResponse();
}
