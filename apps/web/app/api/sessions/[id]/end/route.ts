import { NextResponse, after } from "next/server";
import { z } from "zod";
import { generateSessionWrapUp } from "@repo/ai/chat";
import { completePracticeSession, getPracticeSession, savePracticeRating } from "@repo/db/queries";
import { MAX_DISTRESS, MIN_DISTRESS } from "@repo/db/constants";
import { notFoundResponse, readJson, requireApiUser } from "@/lib/api-route";

const EndSchema = z.object({
  /** The closing reading. Null is a decline; left out means it was never asked
   * for here, because the conversation already had it. */
  distress: z.number().int().min(MIN_DISTRESS).max(MAX_DISTRESS).nullish(),
});

/** Ends a session because the person chose to, rather than the assistant
 * wrapping it up. The summary is written after the response. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireApiUser();
  if (!user.ok) return user.response;
  const { userId } = user;
  const parsed = await readJson(req, EndSchema);
  if (!parsed.ok) return parsed.response;
  const { distress } = parsed.body;
  const { id } = await params;

  const session = await getPracticeSession(userId, id);
  if (!session) return notFoundResponse();

  if (distress !== undefined && session.threadId) {
    await savePracticeRating(userId, {
      threadId: session.threadId,
      phase: "post",
      distress,
      skipped: distress === null,
    });
  }
  await completePracticeSession(userId, id);
  after(() => generateSessionWrapUp(userId, id));

  return NextResponse.json({ ok: true });
}
