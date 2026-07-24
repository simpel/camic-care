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
 * One-click unsubscribe link target from check-in reminder emails
 * (?u=<userId>&t=<hex hmac-sha256(userId, REPORT_UNSUBSCRIBE_SECRET)>, see
 * apps/web/lib/email-unsubscribe.ts — the same signing key both email types
 * share). Deliberately unauthenticated: the HMAC authorizes the write, not a
 * cookie. Reminders and progress reports are separate opt-ins, so this flips
 * only `CheckinReminderPreference.enabled` to false, leaving the report
 * preference (and its own unsubscribe route) untouched.
 */
export async function GET(request: Request) {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const settingsUrl = `${appBase}/you/settings`;

  const url = new URL(request.url);
  const userId = url.searchParams.get("u");
  const token = url.searchParams.get("t");

  // Fails closed: verifyUnsubscribeToken returns false (never throws) when
  // REPORT_UNSUBSCRIBE_SECRET is unset, a param is missing, or the token
  // doesn't match — all three land here as the same 400.
  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: "Link not valid",
        message:
          "This unsubscribe link is invalid or has expired. You can manage your check-in reminder settings from your account instead.",
        linkHref: settingsUrl,
        linkLabel: "Go to Settings",
      }),
      400,
    );
  }

  try {
    // Only turn the reminder off — never create a row here. Creating a
    // (default-off) preference on unsubscribe would be a no-op at best; if a
    // row exists we flip enabled=false, otherwise there's nothing to send
    // anyway (the cron only mails users with an explicit enabled=true row).
    const profileId = await resolveProfileId(userId);
    await prisma.checkinReminderPreference.updateMany({
      where: { profileId },
      data: { enabled: false },
    });
  } catch (err) {
    console.error(
      `[checkin-reminders/unsubscribe] failed to update CheckinReminderPreference for ${userId}`,
      err,
    );
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: "Something went wrong",
        message:
          "We couldn't update your reminder settings just now. You can turn reminders off from your account instead.",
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
        "You won't receive check-in reminders anymore. You can turn them back on in Settings.",
      linkHref: settingsUrl,
      linkLabel: "Go to Settings",
    }),
    200,
  );
}
