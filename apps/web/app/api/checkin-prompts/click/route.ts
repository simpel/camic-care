import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@repo/db";
import { resolveProfileId, saveMoodCheckin } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { verifyCheckinPromptClickToken } from "@/lib/checkin-prompt";

function redirectTo(path: string, request: Request): NextResponse {
  return NextResponse.redirect(new URL(path, request.url));
}

/**
 * The destination every score button in the weekly-checkin email points
 * at, reached via Better Auth's magic-link verify endpoint as its
 * `callbackURL` (see apps/web/app/api/cron/checkin-prompts/route.tsx) — by
 * the time this handler runs, the click has already logged the recipient
 * in, so `auth.api.getSession` below reads a real, just-created session.
 *
 * Logs the score and stops there — see docs/decisions/checkin-vs-session.md:
 * a check-in must never silently become a session, so this path never
 * creates a ChatThread and never spends an LLM call. Every tier lands on
 * the same /you/check-in/{id} confirm page, where a session is offered (never
 * entered) alongside the score.
 *
 * Every failure mode redirects to /you rather than rendering an error
 * page: an expired/reused link (e.g. an email security scanner
 * pre-fetching all 10 buttons before the user ever clicks one — a known
 * failure mode of one-click GET links, already accepted for this app's
 * unsubscribe links) is low-stakes here, so landing the user on their
 * normal chat home is a better fallback than a dead end.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const promptId = url.searchParams.get("p");
  const scoreRaw = url.searchParams.get("s");
  const token = url.searchParams.get("t");
  const score = scoreRaw ? Number(scoreRaw) : NaN;

  if (!promptId || !token || !Number.isInteger(score) || !verifyCheckinPromptClickToken(promptId, score, token)) {
    return redirectTo("/you", request);
  }

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirectTo("/sign-in?redirect=%2Fyou", request);
  }
  const userId = session.user.id;
  const profileId = await resolveProfileId(userId);

  const prompt = await prisma.checkinPrompt.findUnique({
    where: { id: promptId },
  });
  // IDOR guard: a prompt id that doesn't exist or belongs to someone else
  // looks identical to any other invalid-link case above.
  if (!prompt || prompt.profileId !== profileId) {
    return redirectTo("/you", request);
  }

  // Idempotent: a second click of the same (or another) button on an
  // already-answered prompt just returns to the confirm page rather than
  // recording a second score.
  if (prompt.clickedAt) {
    return redirectTo(prompt.checkinId ? `/you/check-in/${prompt.checkinId}` : "/you", request);
  }

  const checkin = await saveMoodCheckin(userId, { rating: score });

  await prisma.checkinPrompt.update({
    where: { id: prompt.id },
    data: { clickedAt: new Date(), score, checkinId: checkin.id },
  });

  return redirectTo(`/you/check-in/${checkin.id}`, request);
}
