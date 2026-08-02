import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { MAX_THREAD_HISTORY_PAGE_SIZE, listThreadMessagesPage } from "@repo/db/queries";
import { auth } from "@/lib/auth";

/**
 * One page of a thread's scrollback, newest page first (#102).
 *
 * The return landing never renders history up front — the greeting is
 * ephemeral and sits alone until the user asks for the thread behind it — so
 * the transcript is fetched from here on demand: once when "Show earlier
 * messages" is tapped, then again per page as the user keeps scrolling up.
 * The session sheet uses the same endpoint to fill in a resumed session's
 * transcript (#101).
 *
 * Read-only and ownership-scoped inside `listThreadMessagesPage`, which
 * treats a thread that isn't the caller's as empty rather than confirming it
 * exists — the same shape of IDOR guard `/api/chat` uses.
 */
export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const threadId = url.searchParams.get("threadId");
  if (!threadId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const before = url.searchParams.get("before") ?? undefined;
  // The first page's cursor is the newest message at page-render time, which
  // hasn't been drawn yet — every page after it walks back from a message
  // that is already on screen.
  const inclusive = url.searchParams.get("inclusive") === "1";
  const limitParam = Number(url.searchParams.get("limit"));
  const limit =
    Number.isInteger(limitParam) && limitParam > 0
      ? Math.min(limitParam, MAX_THREAD_HISTORY_PAGE_SIZE)
      : undefined;

  const page = await listThreadMessagesPage(session.user.id, {
    threadId,
    before,
    inclusive,
    limit,
  });

  return NextResponse.json(page);
}
