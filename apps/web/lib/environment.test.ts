import { afterEach, describe, expect, it, vi } from "vitest";
import { isDevEnvironment } from "./environment";

afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * The regression these cover is a real one: this predicate used to be
 * `!isProduction()`, which is *true on Vercel Preview* — and preview runs
 * against a Neon branch cloned from production with the `dev-seed-*` accounts
 * seeded into it. That published the dev user switcher, and its
 * unauthenticated "mint a session for dev-seed-admin" action, over production
 * data. The "preview" case below is the one that matters.
 */
describe("isDevEnvironment", () => {
  it("is true off-platform, where VERCEL_ENV is unset", () => {
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", undefined);
    expect(isDevEnvironment()).toBe(true);
  });

  it("stays true for a local production build", () => {
    // `next build && next start` on a laptop is still a laptop: NODE_ENV says
    // production, but there is no deployment and no shared database.
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", undefined);
    vi.stubEnv("NODE_ENV", "production");
    expect(isDevEnvironment()).toBe(true);
  });

  it("is false on Vercel preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(isDevEnvironment()).toBe(false);
  });

  it("is false on Vercel preview even when only the public var is set", () => {
    // next.config.ts inlines NEXT_PUBLIC_VERCEL_ENV at build time, so this is
    // the value a client component actually sees.
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "preview");
    expect(isDevEnvironment()).toBe(false);
  });

  it("is false on Vercel production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isDevEnvironment()).toBe(false);
  });

  it("is false for an environment name it has never heard of", () => {
    // The point of keying on "unset" rather than enumerating known
    // environments: a new one cannot opt itself into dev tooling.
    vi.stubEnv("VERCEL_ENV", "staging");
    expect(isDevEnvironment()).toBe(false);
  });
});
