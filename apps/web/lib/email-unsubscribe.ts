import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { resolveProfileId } from "@repo/db/queries";
import { APP_NAME } from "@/lib/app-name";

/**
 * Shared crypto + presentation for the one-click unsubscribe links carried
 * by this app's outbound emails — progress reports
 * (apps/web/app/api/reports/unsubscribe/route.ts) and check-in prompts
 * (apps/web/app/api/checkin-prompts/unsubscribe/route.ts). The HMAC keys
 * only on `userId` (not on which email type), so the token core is
 * genuinely shared: the same signed value authorizes either unsubscribe
 * endpoint, and only the URL path — and the preference each route flips —
 * differs. Kept as one module rather than duplicating the HMAC logic per
 * route so the token format can never drift.
 *
 * Deliberately fails closed: every function here returns `null`/`false`
 * when REPORT_UNSUBSCRIBE_SECRET isn't set, rather than falling back to an
 * unsigned or predictable token. A cron route treats a `null` URL as a
 * hard failure for that send (no unsubscribe link, no email); an
 * unsubscribe route treats a `false` verification as an error response.
 *
 * The env var name (`REPORT_UNSUBSCRIBE_SECRET`) is kept as-is even though
 * the module is email-generic: it already signs a bare `userId` with no
 * report-specific input, so widening its use needs no new secret — every
 * email type shares the one signing key.
 */

function getSecret(): string | null {
  const secret = process.env.REPORT_UNSUBSCRIBE_SECRET;
  return secret && secret.length > 0 ? secret : null;
}

/** Hex HMAC-SHA256 of `userId` under REPORT_UNSUBSCRIBE_SECRET, or `null`
 * if the secret isn't configured. */
function unsubscribeToken(userId: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(userId).digest("hex");
}

function appBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030").replace(/\/$/, "");
}

function buildUnsubscribeUrl(userId: string, path: string): string | null {
  const token = unsubscribeToken(userId);
  if (!token) return null;
  return `${appBase()}${path}?u=${encodeURIComponent(userId)}&t=${token}`;
}

/** Absolute one-click unsubscribe URL for progress-report emails, or `null`
 * if the secret isn't configured (callers must not send without one). */
export function reportUnsubscribeUrl(userId: string): string | null {
  return buildUnsubscribeUrl(userId, "/api/reports/unsubscribe");
}

/** Absolute one-click unsubscribe URL for weekly check-in prompt emails, or
 * `null` if the secret isn't configured. */
export function checkinPromptUnsubscribeUrl(userId: string): string | null {
  return buildUnsubscribeUrl(userId, "/api/checkin-prompts/unsubscribe");
}

/** Absolute one-click unsubscribe URL for session-invite emails, or `null`
 * if the secret isn't configured. */
export function sessionInviteUnsubscribeUrl(userId: string): string | null {
  return buildUnsubscribeUrl(userId, "/api/session-invites/unsubscribe");
}

/** Constant-time verification of a `(userId, token)` pair against the
 * current secret. Returns `false` (never throws) on a missing secret,
 * malformed token, or mismatch. */
function verifyUnsubscribeToken(userId: string, token: string): boolean {
  const expected = unsubscribeToken(userId);
  if (!expected) return false;

  const expectedBuf = Buffer.from(expected, "hex");
  const givenBuf = Buffer.from(token, "hex");
  if (expectedBuf.length !== givenBuf.length) return false;

  return timingSafeEqual(expectedBuf, givenBuf);
}

const FONT_STACK = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

/** Standalone confirmation page shown after an unsubscribe click, shared by
 * both unsubscribe routes so their look (and the Camic Health wordmark/palette)
 * stays identical. Pure string — each route wraps it in its own
 * NextResponse with the right status. */
function unsubscribeConfirmationPage(opts: {
  title: string;
  message: string;
  linkHref: string;
  linkLabel: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${opts.title} &mdash; ${APP_NAME}</title>
</head>
<body style="margin:0;padding:32px 16px;background-color:#6FB8D9;font-family:${FONT_STACK};">
<div style="max-width:480px;margin:0 auto;background-color:#FDF8EC;border:2px solid #B7DCEA;padding:32px;">
<p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#16323D;">${APP_NAME}</p>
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

/** The four pieces of copy `handleUnsubscribeRequest` needs to render the
 * three possible outcomes (bad/expired link, an update failure, success) —
 * each of the three unsubscribe routes supplies its own wording, since
 * what got turned off (and where to turn it back on) differs per route,
 * even though the control flow around it doesn't. */
type UnsubscribeCopy = {
  invalidTitle: string;
  invalidMessage: string;
  errorTitle: string;
  errorMessage: string;
  successTitle: string;
  successMessage: string;
};

/**
 * Shared GET-handler body for every one-click unsubscribe route
 * (progress reports, check-in prompts, session invites): parse and verify
 * the `(u, t)` query params, resolve `userId` to a `profileId`, apply the
 * caller's preference update, and render the shared confirmation page.
 * The three routes differ only in `copy` (their wording) and `apply`
 * (which preference flips) — never in this control flow — so this is the
 * one place that logic lives, rather than three copies of it that could
 * drift (e.g. one route quietly losing the fail-closed check the other
 * two keep). Deliberately keeps the three routes as three distinct URL
 * paths (unsubscribe links live in already-delivered inboxes) — this only
 * dedupes the implementation behind them.
 */
export async function handleUnsubscribeRequest(
  request: Request,
  opts: {
    settingsUrl: string;
    copy: UnsubscribeCopy;
    apply: (profileId: string) => Promise<void>;
    /** Route name for the console.error prefix on an apply failure, e.g.
     * "reports/unsubscribe". */
    logLabel: string;
  },
): Promise<NextResponse> {
  const url = new URL(request.url);
  const userId = url.searchParams.get("u");
  const token = url.searchParams.get("t");

  // Fails closed: verifyUnsubscribeToken itself returns false (never throws)
  // when REPORT_UNSUBSCRIBE_SECRET is unset, a param is missing, or the
  // token doesn't match — all three land here as the same 400.
  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: opts.copy.invalidTitle,
        message: opts.copy.invalidMessage,
        linkHref: opts.settingsUrl,
        linkLabel: "Go to Settings",
      }),
      400,
    );
  }

  try {
    const profileId = await resolveProfileId(userId);
    await opts.apply(profileId);
  } catch (err) {
    console.error(`[${opts.logLabel}] failed to update preference for ${userId}`, err);
    return htmlResponse(
      unsubscribeConfirmationPage({
        title: opts.copy.errorTitle,
        message: opts.copy.errorMessage,
        linkHref: opts.settingsUrl,
        linkLabel: "Go to Settings",
      }),
      400,
    );
  }

  return htmlResponse(
    unsubscribeConfirmationPage({
      title: opts.copy.successTitle,
      message: opts.copy.successMessage,
      linkHref: opts.settingsUrl,
      linkLabel: "Go to Settings",
    }),
    200,
  );
}
