import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed one-click "join the waiting list" link carried by the email a
 * magic-link request sends instead of a sign-in link, when the address has
 * no account and no active invite (see lib/auth.ts's `sendMagicLink`) — the
 * recipient never gets a link that would just be rejected at click time.
 * Same HMAC-over-value shape as lib/email-unsubscribe.ts, keyed on the
 * email itself since there's no userId yet to sign instead.
 */

function getSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required to sign the waitlist-join link");
  }
  return secret;
}

function tokenFor(email: string): string {
  return createHmac("sha256", getSecret()).update(email).digest("hex");
}

/** Absolute `/api/waitlist/join` URL for `email`, signed so the click alone
 * (proof the recipient controls that inbox) is what authorizes the join. */
export function waitlistJoinUrl(email: string): string {
  const appBase = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const token = tokenFor(email);
  return `${appBase}/api/waitlist/join?email=${encodeURIComponent(email)}&t=${token}`;
}

/** Constant-time verification of an `(email, token)` pair. Never throws —
 * returns `false` on any mismatch or malformed token. */
export function verifyWaitlistJoinToken(email: string, token: string): boolean {
  let expectedBuf: Buffer;
  let givenBuf: Buffer;
  try {
    expectedBuf = Buffer.from(tokenFor(email), "hex");
    givenBuf = Buffer.from(token, "hex");
  } catch {
    return false;
  }
  if (expectedBuf.length !== givenBuf.length) return false;
  return timingSafeEqual(expectedBuf, givenBuf);
}
