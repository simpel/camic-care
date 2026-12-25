import { NextResponse } from "next/server";
import { isChatBlockName, loadChatBlock } from "@repo/ai/chat";
import { requireApiUser } from "@/lib/api-route";

/** The data behind a component in a main-chat reply (`reply-library.tsx`).
 * `data: null` means there is nothing to draw. */
export async function GET(req: Request) {
  const user = await requireApiUser();
  if (!user.ok) return user.response;
  const { searchParams } = new URL(req.url);
  const name = searchParams.get("name") ?? "";
  if (!isChatBlockName(name)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  return NextResponse.json({ data: await loadChatBlock(user.userId, name, searchParams) });
}
