import { describe, expect, it, vi } from "vitest";

/**
 * `techniques.ts` imports the real Prisma singleton (`../index`) and
 * `resolveProfileId` (`./profile`) at module load, same as every other file
 * under `src/queries/`. `techniqueSessionOpener` itself never touches
 * either, but mocking them here — same convention as
 * `prisma/seed/dev-users.test.ts` — keeps this test from constructing a
 * real `PrismaPg` adapter against an unset `DATABASE_URL`.
 */
vi.mock("../index", () => ({ prisma: {}, Prisma: {} }));
vi.mock("./profile", () => ({ resolveProfileId: vi.fn() }));

const { techniqueSessionOpener } = await import("./techniques");

describe("techniqueSessionOpener", () => {
  it("names the technique", () => {
    expect(techniqueSessionOpener("Box Breathing")).toBe("Let's work through **Box Breathing** together.");
  });
});
