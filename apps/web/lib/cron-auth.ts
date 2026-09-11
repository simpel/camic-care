import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

/**
 * The bearer-token check every Vercel cron route runs, in one place.
 *
 * Returns a 401 `NextResponse` to hand straight back when the request isn't
 * authorized, or `null` when it is:
 *
 * ```ts
 * const unauthorized = requireCronAuth(request);
 * if (unauthorized) return unauthorized;
 * ```
 *
 * **Fail closed.** An unset or empty `CRON_SECRET` rejects every request
 * rather than reading as "no auth required" — the same posture
 * `lib/email-unsubscribe.ts` takes for unsubscribe tokens. A misconfigured
 * environment gets a dead cron, which is noticed, instead of an open one,
 * which isn't.
 *
 * **Constant time.** The comparison is `timingSafeEqual`, not `!==`. Twenty
 * routes had hand-rolled the string compare, which leaks a byte-at-a-time
 * signal about the secret to anyone who can time the endpoint. That is a
 * long shot over HTTP against a high-entropy secret, and it is also free to
 * not have — the reason to consolidate is the same one `require-admin.ts`
 * exists for: twenty copies of an auth check is twenty chances for one of
 * them to drift.
 */
export function requireCronAuth(request: Request): NextResponse | null {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !timingSafeEqualStrings(authHeader, `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  return null;
}

/** `timingSafeEqual` over two UTF-8 strings. Length is compared first and
 * non-constant-time by necessity (`timingSafeEqual` throws on a length
 * mismatch), which leaks only the secret's length — not its bytes. */
function timingSafeEqualStrings(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}
