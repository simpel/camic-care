import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { generateCheckinReactionMessage } from "@repo/ai/chat";
import { getEntitlements } from "@repo/billing";
import { buildSessionSlug, prisma } from "@repo/db";
import { resolveProfileId, saveMoodCheckin } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { verifyCheckinPromptClickToken } from "@/lib/checkin-prompt";

const THREAD_TITLE = "Weekly check-in";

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

  const prompt = await prisma.weeklyCheckinPrompt.findUnique({
    where: { id: promptId },
    include: { thread: { select: { slug: true } } },
  });
  // IDOR guard: a prompt id that doesn't exist or belongs to someone else
  // looks identical to any other invalid-link case above.
  if (!prompt || prompt.profileId !== profileId) {
    return redirectTo("/you", request);
  }

  // Idempotent: a second click of the same (or another) button on an
  // already-answered prompt just returns to what the first click created,
  // rather than recording a second score or generating a second reaction.
  if (prompt.clickedAt) {
    return redirectTo(prompt.thread?.slug ? `/you/sessions/${prompt.thread.slug}` : "/you", request);
  }

  const checkin = await saveMoodCheckin(userId, { rating: score });

  const entitlements = await getEntitlements(userId);
  if (!entitlements.paid) {
    // The check-in write itself is free (same convention as the MCP/chat
    // checkins_save tool) — only the AI reaction + chat thread are paid.
    // /you renders its own paywall for a non-paid user, so there's nothing
    // more to build here.
    await prisma.weeklyCheckinPrompt.update({
      where: { id: prompt.id },
      data: { clickedAt: new Date(), score, checkinId: checkin.id },
    });
    return redirectTo("/you", request);
  }

  let reactionText: string;
  try {
    reactionText = await generateCheckinReactionMessage(userId, score);
  } catch (err) {
    console.error(`[checkin-prompts/click] failed to generate reaction for user ${userId}`, err);
    reactionText = "Thanks for checking in. What's on your mind today?";
  }

  const thread = await prisma.chatThread.create({
    data: { profileId, title: THREAD_TITLE },
  });
  const slug = buildSessionSlug(THREAD_TITLE, thread.id);

  await prisma.$transaction([
    prisma.chatThread.update({
      where: { id: thread.id },
      data: { slug },
    }),
    prisma.chatMessage.create({
      data: {
        threadId: thread.id,
        role: "assistant",
        parts: [{ type: "text", text: reactionText }],
      },
    }),
    prisma.weeklyCheckinPrompt.update({
      where: { id: prompt.id },
      data: { clickedAt: new Date(), score, checkinId: checkin.id, threadId: thread.id },
    }),
  ]);

  return redirectTo(`/you/sessions/${slug}`, request);
}
