import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signs the `inviteId` carried by a session-invite email's one CTA button
 * (see apps/web/emails/session-invite.tsx and the cron route that builds
 * it, apps/web/app/api/cron/session-invites/route.tsx), so the click route
 * (apps/web/app/api/session-invites/click/route.ts) can trust the id
 * wasn't tampered with in transit. Reuses REPORT_UNSUBSCRIBE_SECRET — see
 * apps/web/lib/email-unsubscribe.ts, which already generalized that name
 * to "the HMAC key this app's emails sign links with" — rather than adding
 * a second secret to configure. Structurally a twin of
 * apps/web/lib/checkin-prompt.ts, one signed id instead of a
 * (promptId, score) pair.
 *
 * Deliberately fails closed: returns `null`/`false` when the secret isn't
 * configured, same convention as checkin-prompt.ts and email-unsubscribe.ts.
 */

function getSecret(): string | null {
  const secret = process.env.REPORT_UNSUBSCRIBE_SECRET;
  return secret && secret.length > 0 ? secret : null;
}

function message(inviteId: string): string {
  return `session-invite:${inviteId}`;
}

/** Hex HMAC-SHA256 of `session-invite:{inviteId}`, or `null` if the secret
 * isn't configured. */
export function sessionInviteClickToken(inviteId: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(message(inviteId)).digest("hex");
}

/** Constant-time verification of an `(inviteId, token)` pair. Returns
 * `false` (never throws) on a missing secret, malformed token, or
 * mismatch. */
export function verifySessionInviteClickToken(inviteId: string, token: string): boolean {
  const expected = sessionInviteClickToken(inviteId);
  if (!expected) return false;

  const expectedBuf = Buffer.from(expected, "hex");
  const givenBuf = Buffer.from(token, "hex");
  if (expectedBuf.length !== givenBuf.length) return false;

  return timingSafeEqual(expectedBuf, givenBuf);
}

/** Relative path (safe as a magic-link `callbackURL`) for the invite
 * email's CTA click destination, or `null` if the secret isn't configured
 * — callers must not send an email whose CTA can't be verified. */
export function sessionInviteClickPath(inviteId: string): string | null {
  const token = sessionInviteClickToken(inviteId);
  if (!token) return null;
  return `/api/session-invites/click?i=${encodeURIComponent(inviteId)}&t=${token}`;
}
