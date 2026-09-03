import { NextResponse } from "next/server";
import { savePracticeRating } from "@repo/db/queries";
import { MIN_DISTRESS, MAX_DISTRESS } from "@repo/db/constants";
import { checkAppAccess } from "@/lib/require-app-access";

/**
 * Records one end of a session's distress reading — the tap on the 0-10 scale
 * the `distress_rating` tool draws.
 *
 * **Why a route rather than a tool that writes.** `request_mood_rating` works
 * the other way: its buttons send the tapped number as the user's next message
 * and the model is expected to call `checkins_save`, so nothing is stored until
 * it does. That is fine for a check-in — the number is the message, and a
 * missed save costs one data point. It is not fine here. These two readings are
 * subtracted from each other to produce the only measure the product has of
 * whether a technique helped, so a `pre` that silently failed to record turns
 * its `post` into noise and the session into a gap. Recording it here makes the
 * write a property of the tap instead of a model behaviour — the same reason
 * the offer card posts its own dismissal.
 *
 * The tapped value is *also* sent into the conversation by the client, so the
 * model can respond to "8" like a person would. That path is for the reply; this
 * one is for the record, and neither depends on the other.
 *
 * Auth and ownership mirror `/api/chat/offers/dismiss`: a session is required,
 * and `savePracticeRating`'s own scoping is the IDOR guard — it refuses a
 * thread that isn't a `kind: session` thread belonging to the caller, which
 * matters because `threadId` arrives from the browser on a card the user could
 * have edited. A refusal is a 404 rather than a silent success: unlike an
 * analytics row, this is the person's own answer, and quietly dropping it while
 * telling the client all is well is how a measurement gap goes unnoticed for a
 * fortnight.
 */
export async function POST(req: Request) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { threadId?: unknown; phase?: unknown; distress?: unknown; skipped?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const threadId = typeof body.threadId === "string" ? body.threadId.trim() : "";
  const phase = body.phase === "pre" || body.phase === "post" ? body.phase : null;
  if (!threadId || !phase) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const skipped = body.skipped === true;

  // Validated here as well as constrained in the database, because the DB's
  // CHECK would surface as a 500 and this is a routine, user-caused shape.
  let distress: number | null = null;
  if (!skipped) {
    if (
      typeof body.distress !== "number" ||
      !Number.isInteger(body.distress) ||
      body.distress < MIN_DISTRESS ||
      body.distress > MAX_DISTRESS
    ) {
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    }
    distress = body.distress;
  }

  const saved = await savePracticeRating(access.session.user.id, {
    threadId,
    phase,
    distress,
    skipped,
  });
  if (!saved) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, phase: saved.phase, distress: saved.distress });
}
