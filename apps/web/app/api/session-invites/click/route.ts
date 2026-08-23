import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import { appendSessionStartNotice, resolveProfileId, launchSession } from "@repo/db/queries";
import { checkAppAccess } from "@/lib/require-app-access";
import { verifySessionInviteClickToken } from "@/lib/session-invite";
import { resolveInviteSession } from "@/src/features/chat/resolve-invite";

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
 * — then skips the main-thread detour entirely (#108): a technique-matched
 * invite (`SessionInvite.techniqueId` set by the session-invites cron's
 * pure-code match) opens straight into a new session, on its own route,
 * for that technique, via `launchSession` (reuses createSessionThread's
 * #101 resume semantics — no parallel creation path) with the invite's
 * stored opener persisted as the session's first message. An invite whose
 * pattern matched no technique falls back to the legacy `/you?invite={id}`
 * main-thread landing instead of guessing one.
 *
 * Every failure mode redirects to / rather than rendering an error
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
    return redirectTo("/", request);
  }

  const access = await checkAppAccess();
  if (access.status === "no-session") {
    return redirectTo("/sign-in", request);
  }
  if (access.status === "no-access") {
    return redirectTo(`/waitlist?email=${encodeURIComponent(access.email)}`, request);
  }
  const userId = access.session.user.id;
  const profileId = await resolveProfileId(userId);

  const invite = await prisma.sessionInvite.findUnique({ where: { id: inviteId } });
  // IDOR guard: an invite id that doesn't exist or belongs to someone else
  // looks identical to any other invalid-link case above.
  if (!invite || invite.profileId !== profileId) {
    return redirectTo("/", request);
  }

  // Idempotent: a second click of an already-clicked invite just redirects
  // again rather than re-stamping clickedAt.
  if (!invite.clickedAt) {
    await prisma.sessionInvite.update({
      where: { id: invite.id },
      data: { clickedAt: new Date() },
    });
  }

  const inviteSession = await resolveInviteSession(userId, invite.id);
  if (inviteSession) {
    const started = await launchSession(userId, inviteSession);
    const url = `/sessions/${started.slug ?? started.id}`;
    // Same main-thread record a session started from the chat card leaves
    // (`POST /api/chat/sessions`). This path skips the main thread entirely —
    // an email link opens the session directly — so without it, the only
    // trace back home would be the session's own row in /sessions. Never
    // fails the redirect: the session exists, and the user is on their way
    // into it.
    try {
      await appendSessionStartNotice(userId, {
        sessionThreadId: started.id,
        slug: started.slug,
        techniqueName: inviteSession.techniqueName,
        techniqueSlug: inviteSession.techniqueSlug,
        resumed: started.resumed,
        opener: started.resumed ? null : (inviteSession.opener ?? null),
        url,
      });
    } catch (err) {
      console.error("[session-invites] failed to record the session start", err);
    }
    return redirectTo(url, request);
  }

  return redirectTo(`/you?invite=${encodeURIComponent(invite.id)}`, request);
}
