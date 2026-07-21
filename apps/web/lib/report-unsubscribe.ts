import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signs/verifies the one-click unsubscribe link sent in progress-report
 * emails (see apps/web/app/api/cron/reports/route.ts, which builds the
 * link, and apps/web/app/api/reports/unsubscribe/route.ts, which verifies
 * it). Kept as one shared module rather than duplicating the HMAC logic in
 * both routes, so the two can never drift out of sync on the token format.
 *
 * Deliberately fails closed: every function here returns `null`/`false`
 * when REPORT_UNSUBSCRIBE_SECRET isn't set, rather than falling back to an
 * unsigned or predictable token. The cron route treats a `null` URL as a
 * hard failure for that send (no unsubscribe link, no email); the
 * unsubscribe route treats a `false` verification as an error response.
 */

function getSecret(): string | null {
  const secret = process.env.REPORT_UNSUBSCRIBE_SECRET;
  return secret && secret.length > 0 ? secret : null;
}

/** Hex HMAC-SHA256 of `userId` under REPORT_UNSUBSCRIBE_SECRET, or `null`
 * if the secret isn't configured. */
export function reportUnsubscribeToken(userId: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(userId).digest("hex");
}

/** Absolute one-click unsubscribe URL for `userId`, or `null` if the
 * secret isn't configured (callers must not send an email without one). */
export function reportUnsubscribeUrl(userId: string): string | null {
  const token = reportUnsubscribeToken(userId);
  if (!token) return null;
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/api/reports/unsubscribe?u=${encodeURIComponent(userId)}&t=${token}`;
}

/** Constant-time verification of a `(userId, token)` pair against the
 * current secret. Returns `false` (never throws) on a missing secret,
 * malformed token, or mismatch. */
export function verifyReportUnsubscribeToken(userId: string, token: string): boolean {
  const expected = reportUnsubscribeToken(userId);
  if (!expected) return false;

  const expectedBuf = Buffer.from(expected, "hex");
  const givenBuf = Buffer.from(token, "hex");
  if (expectedBuf.length !== givenBuf.length) return false;

  return timingSafeEqual(expectedBuf, givenBuf);
}
