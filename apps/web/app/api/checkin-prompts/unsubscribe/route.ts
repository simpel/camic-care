import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { unsubscribeConfirmationPage, verifyUnsubscribeToken } from "@/lib/email-unsubscribe";

function htmlResponse(body: string, status: number): NextResponse {
  return new NextResponse(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/**
 * One-click unsubscribe link target from weekly check-in emails
 * (?u=<userId>&t=<hex hmac-sha256(userId, REPORT_UNSUBSCRIBE_SECRET)>, see
 * apps/web/lib/email-unsubscribe.ts — the same signing key every email
 * type shares). Deliberately unauthenticated: the HMAC authorizes the
 * write, not a cookie. This flips only `WeeklyCheckinPreference.enabled`
 * to false, leaving the progress-report preference (and its own
 * unsubscribe route) untouched.
 */
export async function GET(request: Request) {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const settingsUrl = `${appBase}/you/settings`;

  const url = new URL(request.url);
  const userId = url.searchParams.get("u");
  const token = url.searchParams.get("t");

  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: "Link not valid",
        message:
          "This unsubscribe link is invalid or has expired. You can manage your check-in email settings from your account instead.",
        linkHref: settingsUrl,
        linkLabel: "Go to Settings",
      }),
      400,
    );
  }

  try {
    // Only turn the prompt off — never create a row here. Creating a
    // (default-off) preference on unsubscribe would be a no-op at best; if
    // a row exists we flip enabled=false, otherwise there's nothing to
    // send anyway (the cron only mails users with an explicit enabled=true
    // row).
    const profileId = await resolveProfileId(userId);
    await prisma.weeklyCheckinPreference.updateMany({
      where: { profileId },
      data: { enabled: false },
    });
  } catch (err) {
    console.error(`[checkin-prompts/unsubscribe] failed to update WeeklyCheckinPreference for ${userId}`, err);
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: "Something went wrong",
        message:
          "We couldn't update your check-in email settings just now. You can turn them off from your account instead.",
        linkHref: settingsUrl,
        linkLabel: "Go to Settings",
      }),
      400,
    );
  }

  return htmlResponse(
    unsubscribeConfirmationPage({
      title: "Unsubscribed",
      message:
        "You won't receive weekly check-in emails anymore. You can turn them back on in Settings.",
      linkHref: settingsUrl,
      linkLabel: "Go to Settings",
    }),
    200,
  );
}
