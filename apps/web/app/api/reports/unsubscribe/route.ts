import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import { verifyReportUnsubscribeToken } from "@/lib/report-unsubscribe";

const FONT_STACK = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

function confirmationPage(opts: { title: string; message: string; linkHref: string; linkLabel: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${opts.title} &mdash; Therapy</title>
</head>
<body style="margin:0;padding:32px 16px;background-color:#6FB8D9;font-family:${FONT_STACK};">
<div style="max-width:480px;margin:0 auto;background-color:#FDF8EC;border:2px solid #B7DCEA;padding:32px;">
<p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#16323D;">Therapy</p>
<h1 style="margin:24px 0 12px;font-size:20px;color:#16323D;">${opts.title}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#16323D;">${opts.message}</p>
<a href="${opts.linkHref}" style="display:inline-block;font-size:14px;color:#E8622C;">${opts.linkLabel}</a>
</div>
</body>
</html>`;
}

function htmlResponse(body: string, status: number): NextResponse {
  return new NextResponse(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

/**
 * One-click unsubscribe link target from progress-report emails
 * (?u=<userId>&t=<hex hmac-sha256(userId, REPORT_UNSUBSCRIBE_SECRET)>, see
 * apps/web/lib/report-unsubscribe.ts and the link the cron route builds
 * with it). Deliberately unauthenticated — a recipient clicking from their
 * inbox is very unlikely to have an active browser session, and the HMAC
 * itself is what authorizes the write, not a cookie.
 */
export async function GET(request: Request) {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const settingsUrl = `${appBase}/dashboard/settings`;

  const url = new URL(request.url);
  const userId = url.searchParams.get("u");
  const token = url.searchParams.get("t");

  // Fails closed: verifyReportUnsubscribeToken itself returns false (never
  // throws) when REPORT_UNSUBSCRIBE_SECRET is unset, a param is missing, or
  // the token doesn't match — all three land here as the same 400.
  if (!userId || !token || !verifyReportUnsubscribeToken(userId, token)) {
    return htmlResponse(
      confirmationPage({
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
    await prisma.reportPreference.upsert({
      where: { userId },
      create: { userId, cadence: "off" },
      update: { cadence: "off" },
    });
  } catch (err) {
    console.error(`[reports/unsubscribe] failed to update ReportPreference for ${userId}`, err);
    return htmlResponse(
      confirmationPage({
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
    confirmationPage({
      title: "Unsubscribed",
      message:
        "You won't receive progress reports anymore. You can turn them back on in Settings.",
      linkHref: settingsUrl,
      linkLabel: "Go to Settings",
    }),
    200,
  );
}
