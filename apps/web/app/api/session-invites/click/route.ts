import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { verifySessionInviteClickToken } from "@/lib/session-invite";

function redirectTo(path: string, request: Request): NextResponse {
  return NextResponse.redirect(new URL(path, request.url));
}

/**
 * The destination the session-invite email's one CTA button points at,
 * reached via Better Auth's magic-link verify endpoint as its
 * `callbackURL` (see apps/web/app/api/cron/session-invites/route.tsx) — by
 * the time this handler runs, the click has already logged the recipient
 * in, so `auth.api.getSession` below reads a real, just-created session.
 *
 * Idempotently stamps `clickedAt` — the conversion signal for this invite
 * — and redirects to `/you/session?invite={id}` so `PaidChat`
 * (apps/web/app/you/session/page.tsx) can resolve the LLM-written opening
 * line instead of the generic one. No `ChatThread` is created here: per
 * docs/decisions/checkin-vs-session.md, `/you/session` stays ephemeral
 * until the user's first real message, regardless of how they arrived.
 *
 * Every failure mode redirects to /you rather than rendering an error
 * page, same convention as the check-in click route (an expired/reused
 * link — e.g. an email security scanner pre-fetching the link before the
 * user ever clicks it — is low-stakes here, so landing on the normal chat
 * home is a better fallback than a dead end).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const inviteId = url.searchParams.get("i");
  const token = url.searchParams.get("t");

  if (!inviteId || !token || !verifySessionInviteClickToken(inviteId, token)) {
    return redirectTo("/you", request);
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirectTo("/sign-in?redirect=%2Fyou", request);
  }
  const userId = session.user.id;
  const profileId = await resolveProfileId(userId);

  const invite = await prisma.sessionInvite.findUnique({ where: { id: inviteId } });
  // IDOR guard: an invite id that doesn't exist or belongs to someone else
  // looks identical to any other invalid-link case above.
  if (!invite || invite.profileId !== profileId) {
    return redirectTo("/you", request);
  }

  // Idempotent: a second click of an already-clicked invite just redirects
  // again rather than re-stamping clickedAt.
  if (!invite.clickedAt) {
    await prisma.sessionInvite.update({
      where: { id: invite.id },
      data: { clickedAt: new Date() },
    });
  }

  return redirectTo(`/you/session?invite=${encodeURIComponent(invite.id)}`, request);
}
