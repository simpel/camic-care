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
  it("leads with the tagline when present", () => {
    expect(techniqueSessionOpener("Cognitive Restructuring", "Test a thought against the evidence.", null)).toBe(
      "Let's work through **Cognitive Restructuring** together — Test a thought against the evidence.",
    );
  });

  it("falls back to bestForSummary when there's no tagline", () => {
    expect(
      techniqueSessionOpener(
        "Cognitive Restructuring",
        null,
        "A specific worry tied to a specific situation: one you're still unsure about.",
      ),
    ).toBe(
      "Let's work through **Cognitive Restructuring** together — A specific worry tied to a specific " +
        "situation: one you're still unsure about.",
    );
  });

  it("drops the lead-in clause entirely when neither is set", () => {
    expect(techniqueSessionOpener("Cognitive Restructuring", null, null)).toBe(
      "Let's work through **Cognitive Restructuring** together.",
    );
  });

  it("appends context as its own sentence, after the lead-in", () => {
    expect(
      techniqueSessionOpener(
        "Cognitive Restructuring",
        "Test a thought against the evidence.",
        null,
        "It sounds like you've been replaying that meeting and assuming the worst.",
      ),
    ).toBe(
      "Let's work through **Cognitive Restructuring** together — Test a thought against the evidence. " +
        "It sounds like you've been replaying that meeting and assuming the worst.",
    );
  });

  it("appends context even with no tagline/bestForSummary lead-in", () => {
    expect(techniqueSessionOpener("Box Breathing", null, null, "You mentioned your heart's been racing.")).toBe(
      "Let's work through **Box Breathing** together. You mentioned your heart's been racing.",
    );
  });

  it("omits the context sentence when it's undefined, null, or empty", () => {
    expect(techniqueSessionOpener("Box Breathing", null, null, undefined)).toBe(
      "Let's work through **Box Breathing** together.",
    );
    expect(techniqueSessionOpener("Box Breathing", null, null, null)).toBe(
      "Let's work through **Box Breathing** together.",
    );
    expect(techniqueSessionOpener("Box Breathing", null, null, "")).toBe(
      "Let's work through **Box Breathing** together.",
    );
  });
});
