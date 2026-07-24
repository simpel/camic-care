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
 * One-click unsubscribe link target from progress-report emails
 * (?u=<userId>&t=<hex hmac-sha256(userId, REPORT_UNSUBSCRIBE_SECRET)>, see
 * apps/web/lib/email-unsubscribe.ts and the link the cron route builds
 * with it). Deliberately unauthenticated — a recipient clicking from their
 * inbox is very unlikely to have an active browser session, and the HMAC
 * itself is what authorizes the write, not a cookie. Flips only the report
 * preference off; the separate check-in reminder opt-in has its own route.
 */
export async function GET(request: Request) {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const settingsUrl = `${appBase}/you/settings`;

  const url = new URL(request.url);
  const userId = url.searchParams.get("u");
  const token = url.searchParams.get("t");

  // Fails closed: verifyUnsubscribeToken itself returns false (never throws)
  // when REPORT_UNSUBSCRIBE_SECRET is unset, a param is missing, or the
  // token doesn't match — all three land here as the same 400.
  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: "Link not valid",
        message:
          "This unsubscribe link is invalid or has expired. You can manage your progress-report settings from your account instead.",
        linkHref: settingsUrl,
        linkLabel: "Go to Settings",
      }),
      400,
    );
  }

  try {
    const profileId = await resolveProfileId(userId);
    await prisma.reportPreference.upsert({
      where: { profileId },
      create: { profileId, cadence: "off" },
      update: { cadence: "off" },
    });
  } catch (err) {
    console.error(`[reports/unsubscribe] failed to update ReportPreference for ${userId}`, err);
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: "Something went wrong",
        message:
          "We couldn't update your report settings just now. You can turn reports off from your account instead.",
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
        "You won't receive progress reports anymore. You can turn them back on in Settings.",
      linkHref: settingsUrl,
      linkLabel: "Go to Settings",
    }),
    200,
  );
}
