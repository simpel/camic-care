import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signs the (promptId, score) pair carried by each of a weekly-checkin
 * email's 10 score buttons (see apps/web/emails/weekly-checkin.tsx and the
 * cron route that builds them, apps/web/app/api/cron/checkin-prompts/
 * route.tsx), so the click route
 * (apps/web/app/api/checkin-prompts/click/route.ts) can trust the score
 * wasn't tampered with in transit. Reuses REPORT_UNSUBSCRIBE_SECRET — see
 * apps/web/lib/email-unsubscribe.ts, which already generalized that name
 * to "the HMAC key this app's emails sign links with" — rather than adding
 * a second secret to configure.
 *
 * Deliberately fails closed: returns `null`/`false` when the secret isn't
 * configured, same convention as email-unsubscribe.ts.
 */

function getSecret(): string | null {
  const secret = process.env.REPORT_UNSUBSCRIBE_SECRET;
  return secret && secret.length > 0 ? secret : null;
}

function message(promptId: string, score: number): string {
  return `checkin-prompt:${promptId}:${score}`;
}

/** Hex HMAC-SHA256 of `checkin-prompt:{promptId}:{score}`, or `null` if the
 * secret isn't configured. */
export function checkinPromptClickToken(promptId: string, score: number): string | null {
  const secret = getSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(message(promptId, score)).digest("hex");
}

/** Constant-time verification of a `(promptId, score, token)` triple.
 * Returns `false` (never throws) on a missing secret, malformed token, or
 * mismatch. */
export function verifyCheckinPromptClickToken(promptId: string, score: number, token: string): boolean {
  const expected = checkinPromptClickToken(promptId, score);
  if (!expected) return false;

  const expectedBuf = Buffer.from(expected, "hex");
  const givenBuf = Buffer.from(token, "hex");
  if (expectedBuf.length !== givenBuf.length) return false;

  return timingSafeEqual(expectedBuf, givenBuf);
}

/** Relative path (safe as a magic-link `callbackURL`) for one score
 * button's click destination, or `null` if the secret isn't configured —
 * callers must not send an email whose buttons can't be verified. */
export function checkinPromptClickPath(promptId: string, score: number): string | null {
  const token = checkinPromptClickToken(promptId, score);
  if (!token) return null;
  return `/api/checkin-prompts/click?p=${encodeURIComponent(promptId)}&s=${score}&t=${token}`;
}
