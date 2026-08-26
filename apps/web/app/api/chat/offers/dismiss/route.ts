import { NextResponse } from "next/server";
import { resolveTechniqueOffer } from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";

/**
 * Resolves a `TechniqueOffer` as `dismissed` — the card's "Not for me"
 * control, wired the same way `POST /api/chat/sessions` wires the card's
 * start buttons (`TechniqueCard`'s `onDismiss`, threaded through
 * `chat-client.tsx`; the UI package never calls a route directly).
 *
 * Before this route existed, `dismissed` was declared in `OfferOutcome` and
 * read by `recentlyDeclinedTechniqueIds` but never written by anything — the
 * cooldown that filters on `outcome IN (dismissed, ignored)` only ever saw
 * half its intended signal. See `technique-offers.ts`'s doc comment on
 * `recentlyDeclinedTechniqueIds`, which already named this exact path.
 *
 * Best-effort like every other analytics write on this surface:
 * `resolveTechniqueOffer` swallows and logs its own failures, so a dismiss
 * that fails to record never turns into an error response — there is nothing
 * for the tapper to retry and nothing worth costing them a reaction over.
 * Auth/ownership mirrors `/api/chat/sessions`: a session is required, and
 * `resolveTechniqueOffer`'s own `userId` scoping is the IDOR guard, since an
 * offer id arrives from the browser on a card the user could have edited.
 */
export async function POST(req: Request) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { offerId?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const offerId = typeof body.offerId === "string" ? body.offerId.trim() : "";
  if (!offerId) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  await resolveTechniqueOffer({
    offerId,
    outcome: "dismissed",
    userId: access.session.user.id,
  });

  return NextResponse.json({ ok: true });
}
