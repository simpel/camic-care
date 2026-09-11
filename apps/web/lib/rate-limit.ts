import { headers } from "next/headers";

/**
 * A fixed-window, per-instance rate limiter for the handful of endpoints that
 * are reachable without a session and cost real money when abused.
 *
 * **What this is and isn't.** State lives in a `Map` in the server instance's
 * memory. Vercel's Fluid Compute reuses an instance across concurrent and
 * consecutive requests, so in practice one caller hammering an endpoint lands
 * in the same bucket and gets stopped — but the app scales to several
 * instances and regions, so the true global limit is `limit × instances`, not
 * `limit`. That makes this a cost-and-noise control, not a security boundary.
 *
 * The durable control is Vercel's WAF rate-limiting rules (or BotID), which
 * run at the edge before a function is even invoked and hold one counter
 * across the whole deployment. This exists because it ships with the code,
 * needs no dashboard state to stay in sync with the routes it protects, and
 * turns "unlimited" into "bounded" today. Configure the WAF rule as well; the
 * two compose, and neither makes the other redundant.
 *
 * Deliberately not Redis/KV-backed: there is no KV in this project, and adding
 * a storage dependency for this would be a larger decision than the problem
 * warrants.
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Above this many tracked keys, expired buckets are swept before inserting a
 * new one. Bounds memory on an instance that has seen a lot of distinct
 * callers without paying for a sweep on every single request. */
const SWEEP_THRESHOLD = 5_000;

function sweep(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number };

/**
 * Counts one hit against `key` and reports whether it is allowed.
 *
 * `key` must namespace the route as well as the caller (`"waitlist:1.2.3.4"`),
 * so two limited endpoints don't share a counter.
 */
export function rateLimit(
  key: string,
  opts: { limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    if (buckets.size >= SWEEP_THRESHOLD) sweep(now);
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return { ok: true };
  }

  existing.count += 1;
  if (existing.count > opts.limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000) };
  }
  return { ok: true };
}

/**
 * The caller's IP as the platform sees it.
 *
 * Reads the leftmost `x-forwarded-for` entry, which on Vercel is the real
 * client address — the platform overwrites the header rather than appending to
 * a client-supplied one, so it can't be spoofed here the way it could behind a
 * naive proxy. Falls back to a shared `"unknown"` bucket when absent (local
 * dev), which is stricter than failing open.
 */
export async function callerIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || h.get("x-real-ip") || "unknown";
}
