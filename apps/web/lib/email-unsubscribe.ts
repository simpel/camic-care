import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Shared crypto + presentation for the one-click unsubscribe links carried
 * by this app's outbound emails — progress reports
 * (apps/web/app/api/reports/unsubscribe/route.ts), check-in reminders
 * (apps/web/app/api/checkin-reminders/unsubscribe/route.ts), and weekly
 * check-in prompts (apps/web/app/api/checkin-prompts/unsubscribe/route.ts).
 * The HMAC keys only on `userId` (not on which email type), so the token
 * core is genuinely shared: the same signed value authorizes any of the
 * three unsubscribe endpoints, and only the URL path — and the preference
 * each route flips — differs. Kept as one module rather than duplicating
 * the HMAC logic per route so the token format can never drift.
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
export function unsubscribeToken(userId: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(userId).digest("hex");
}

function appBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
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

/** Absolute one-click unsubscribe URL for check-in reminder emails, or
 * `null` if the secret isn't configured. */
export function checkinReminderUnsubscribeUrl(userId: string): string | null {
  return buildUnsubscribeUrl(userId, "/api/checkin-reminders/unsubscribe");
}

/** Absolute one-click unsubscribe URL for weekly check-in prompt emails, or
 * `null` if the secret isn't configured. */
export function checkinPromptUnsubscribeUrl(userId: string): string | null {
  return buildUnsubscribeUrl(userId, "/api/checkin-prompts/unsubscribe");
}

/** Constant-time verification of a `(userId, token)` pair against the
 * current secret. Returns `false` (never throws) on a missing secret,
 * malformed token, or mismatch. */
export function verifyUnsubscribeToken(userId: string, token: string): boolean {
  const expected = unsubscribeToken(userId);
  if (!expected) return false;

  const expectedBuf = Buffer.from(expected, "hex");
  const givenBuf = Buffer.from(token, "hex");
  if (expectedBuf.length !== givenBuf.length) return false;

  return timingSafeEqual(expectedBuf, givenBuf);
}

const FONT_STACK = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

/** Standalone confirmation page shown after an unsubscribe click, shared by
 * both unsubscribe routes so their look (and the Therapy wordmark/palette)
 * stays identical. Pure string — each route wraps it in its own
 * NextResponse with the right status. */
export function unsubscribeConfirmationPage(opts: {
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
