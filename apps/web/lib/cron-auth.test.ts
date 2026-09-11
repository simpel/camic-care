import { afterEach, describe, expect, it, vi } from "vitest";
import { requireCronAuth } from "./cron-auth";

afterEach(() => {
  vi.unstubAllEnvs();
});

function get(headers: Record<string, string> = {}): Request {
  return new Request("https://example.test/api/cron/whatever", { headers });
}

describe("requireCronAuth", () => {
  it("allows a request carrying the configured secret", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(requireCronAuth(get({ authorization: "Bearer s3cret" }))).toBeNull();
  });

  it("rejects a wrong secret", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    const res = requireCronAuth(get({ authorization: "Bearer nope" }));
    expect(res?.status).toBe(401);
    await expect(res?.json()).resolves.toEqual({ error: "unauthorized" });
  });

  it("rejects a missing authorization header", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(requireCronAuth(get())?.status).toBe(401);
  });

  it("rejects the bare secret without the Bearer scheme", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(requireCronAuth(get({ authorization: "s3cret" }))?.status).toBe(401);
  });

  it("rejects a secret with the right prefix but extra bytes", () => {
    // Guards against ever being rewritten as a `startsWith` check.
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(requireCronAuth(get({ authorization: "Bearer s3cretextra" }))?.status).toBe(401);
  });

  it("fails closed when CRON_SECRET is unset", () => {
    vi.stubEnv("CRON_SECRET", undefined);
    expect(requireCronAuth(get())?.status).toBe(401);
    expect(requireCronAuth(get({ authorization: "Bearer " }))?.status).toBe(401);
  });

  it("fails closed when CRON_SECRET is empty", () => {
    // The shape that motivated the explicit check: `Bearer ${""}` would
    // otherwise match a request sending exactly "Bearer ".
    vi.stubEnv("CRON_SECRET", "");
    expect(requireCronAuth(get({ authorization: "Bearer " }))?.status).toBe(401);
  });

  it("does not throw on a header whose UTF-8 byte length differs from its character length", () => {
    // `timingSafeEqual` throws on a length mismatch, so the helper compares
    // byte lengths first. "é" is one character but two UTF-8 bytes, which is
    // exactly the case where comparing character counts would let a
    // mismatched pair reach `timingSafeEqual` and turn a 401 into a 500.
    // (Headers are ByteStrings, so anything above Latin-1 can never be
    // constructed here in the first place.)
    vi.stubEnv("CRON_SECRET", "sécret");
    expect(() => requireCronAuth(get({ authorization: "Bearer secret" }))).not.toThrow();
    expect(requireCronAuth(get({ authorization: "Bearer secret" }))?.status).toBe(401);
    expect(requireCronAuth(get({ authorization: "Bearer sécret" }))).toBeNull();
  });

  it("rejects a much longer header without throwing", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(requireCronAuth(get({ authorization: `Bearer ${"a".repeat(5_000)}` }))?.status).toBe(401);
  });
});
