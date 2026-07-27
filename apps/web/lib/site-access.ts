import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Pre-launch site gate (see proxy.ts): a stateless signed cookie meaning
 * "this browser redeemed an invite code," checked on every page request
 * before Better Auth's own session even exists. Same HMAC-over-JSON shape as
 * the profile claim token (packages/db/src/queries/profile.ts) — no DB row
 * to store or clean up, and no PII in the payload since it isn't bound to a
 * person, just a browser.
 */

export const SITE_ACCESS_COOKIE = "site_access";

const SITE_ACCESS_TTL_MS = 180 * 24 * 60 * 60_000; // 180 days

function siteAccessSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required to sign the site-access cookie");
  }
  return secret;
}

export function createSiteAccessToken(): string {
  const payload = Buffer.from(JSON.stringify({ e: Date.now() + SITE_ACCESS_TTL_MS })).toString(
    "base64url",
  );
  const sig = createHmac("sha256", siteAccessSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySiteAccessToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expected = createHmac("sha256", siteAccessSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as { e?: unknown };
    if (typeof parsed.e !== "number") return false;
    return Date.now() <= parsed.e;
  } catch {
    return false;
  }
}

/** Options for setting `SITE_ACCESS_COOKIE` via `cookies().set(...)`. */
export const SITE_ACCESS_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SITE_ACCESS_TTL_MS / 1000,
};
