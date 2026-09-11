import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: vi.fn() }));

import { headers } from "next/headers";
import { callerIp, rateLimit } from "./rate-limit";

const OPTS = { limit: 3, windowMs: 60_000 };

// Bucket state is module-level and shared, so every test needs its own key.
let n = 0;
function freshKey(): string {
  n += 1;
  return `test-${n}`;
}

describe("rateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows up to the limit and refuses the next hit", () => {
    const key = freshKey();
    expect(rateLimit(key, OPTS).ok).toBe(true);
    expect(rateLimit(key, OPTS).ok).toBe(true);
    expect(rateLimit(key, OPTS).ok).toBe(true);
    expect(rateLimit(key, OPTS).ok).toBe(false);
  });

  it("reports how long to wait", () => {
    const key = freshKey();
    for (let i = 0; i < OPTS.limit; i += 1) rateLimit(key, OPTS);
    vi.advanceTimersByTime(20_000);

    const refused = rateLimit(key, OPTS);
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.retryAfterSeconds).toBe(40);
    }
  });

  it("lets the caller through again once the window rolls over", () => {
    const key = freshKey();
    for (let i = 0; i < OPTS.limit; i += 1) rateLimit(key, OPTS);
    expect(rateLimit(key, OPTS).ok).toBe(false);

    vi.advanceTimersByTime(OPTS.windowMs + 1);
    expect(rateLimit(key, OPTS).ok).toBe(true);
  });

  it("counts each key separately", () => {
    const a = freshKey();
    const b = freshKey();
    for (let i = 0; i < OPTS.limit; i += 1) rateLimit(a, OPTS);
    expect(rateLimit(a, OPTS).ok).toBe(false);
    // Namespacing is the caller's job (`"waitlist:<ip>"`), and this is what
    // makes two limited endpoints not share a budget.
    expect(rateLimit(b, OPTS).ok).toBe(true);
  });
});

describe("callerIp", () => {
  function stubHeaders(map: Record<string, string>) {
    vi.mocked(headers).mockResolvedValue({
      get: (name: string) => map[name.toLowerCase()] ?? null,
    } as unknown as Awaited<ReturnType<typeof headers>>);
  }

  it("takes the leftmost x-forwarded-for entry", async () => {
    // Vercel overwrites this header rather than appending to a client-supplied
    // one, so the leftmost entry is the real client address.
    stubHeaders({ "x-forwarded-for": "203.0.113.7, 70.41.3.18" });
    await expect(callerIp()).resolves.toBe("203.0.113.7");
  });

  it("trims whitespace", async () => {
    stubHeaders({ "x-forwarded-for": "  203.0.113.7 " });
    await expect(callerIp()).resolves.toBe("203.0.113.7");
  });

  it("falls back to x-real-ip", async () => {
    stubHeaders({ "x-real-ip": "198.51.100.4" });
    await expect(callerIp()).resolves.toBe("198.51.100.4");
  });

  it("falls back to a shared bucket rather than failing open", async () => {
    stubHeaders({});
    await expect(callerIp()).resolves.toBe("unknown");
  });

  it("ignores an empty x-forwarded-for", async () => {
    stubHeaders({ "x-forwarded-for": "", "x-real-ip": "198.51.100.4" });
    await expect(callerIp()).resolves.toBe("198.51.100.4");
  });
});
