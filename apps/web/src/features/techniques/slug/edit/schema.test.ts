import { describe, expect, it } from "vitest";
import { techniqueFacetPatchSchema } from "./schema";

/**
 * The facet patch exists as a *patch* rather than one action per column because
 * intensity and duration are pairs with an invariant. These cover that
 * invariant and the bounds, since both are enforced server-side and a form
 * resolver is not where correctness lives.
 */
describe("techniqueFacetPatchSchema", () => {
  it("accepts a single field on its own", () => {
    // The reason this is `.partial()`: editing one select shouldn't require
    // resending every other facet.
    expect(techniqueFacetPatchSchema.safeParse({ effort: "micro" }).success).toBe(true);
    expect(techniqueFacetPatchSchema.safeParse({ proactiveTier: "freely" }).success).toBe(true);
  });

  it("rejects an inverted intensity band", () => {
    const result = techniqueFacetPatchSchema.safeParse({ intensityMin: 8, intensityMax: 3 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/can't exceed/i);
  });

  it("rejects an inverted duration range", () => {
    const result = techniqueFacetPatchSchema.safeParse({
      durationMinutesMin: 40,
      durationMinutesMax: 10,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/can't exceed/i);
  });

  it("accepts a band where both ends are equal", () => {
    // A technique for exactly one intensity is legitimate, so the check has to
    // be `>` and not `>=`.
    expect(
      techniqueFacetPatchSchema.safeParse({ intensityMin: 5, intensityMax: 5 }).success,
    ).toBe(true);
  });

  it("skips the pair check when only one end is present", () => {
    // Editing one endpoint alone must stay valid — the editor sends both
    // precisely so the check can be complete, but the schema mustn't reject a
    // partial patch it can't evaluate.
    expect(techniqueFacetPatchSchema.safeParse({ intensityMin: 9 }).success).toBe(true);
    expect(techniqueFacetPatchSchema.safeParse({ durationMinutesMax: 5 }).success).toBe(true);
  });

  it("keeps intensity inside the 0-10 scale the app already uses", () => {
    // Same scale as TIPP's own `distressLevel` variable; a band outside it
    // could never be matched against anything.
    expect(techniqueFacetPatchSchema.safeParse({ intensityMax: 11 }).success).toBe(false);
    expect(techniqueFacetPatchSchema.safeParse({ intensityMin: -1 }).success).toBe(false);
  });

  it("rejects a zero-minute duration", () => {
    // Duration is a hard filter against `durationMinutesMin`; a zero would make
    // the technique match every stated time constraint.
    expect(techniqueFacetPatchSchema.safeParse({ durationMinutesMin: 0 }).success).toBe(false);
  });

  it("rejects unknown enum members", () => {
    expect(techniqueFacetPatchSchema.safeParse({ proactiveTier: "always" }).success).toBe(false);
    expect(techniqueFacetPatchSchema.safeParse({ modality: "vibes" }).success).toBe(false);
    expect(techniqueFacetPatchSchema.safeParse({ requires: ["daylight"] }).success).toBe(false);
  });

  it("accepts an empty requires array", () => {
    // Clearing every requirement is a real edit, not a missing value.
    expect(techniqueFacetPatchSchema.safeParse({ requires: [] }).success).toBe(true);
  });
});
