import { describe, expect, it } from "vitest";
import { policyPatchSchema } from "./schema";

/**
 * Bounds on the suggestion policy. Each one is where the value stops meaning
 * anything rather than an arbitrary guardrail, so the tests are written against
 * that reasoning — if a bound changes, the test should have to justify it.
 */
describe("policyPatchSchema", () => {
  it("accepts a single field, since the editor saves one at a time", () => {
    expect(policyPatchSchema.safeParse({ minProximity: 0.28 }).success).toBe(true);
  });

  it("rejects an empty patch", () => {
    // A PATCH with nothing in it would still bump `version` and stamp a new
    // policy version onto every subsequent gate event, splitting the analytics
    // window for no change at all.
    expect(policyPatchSchema.safeParse({}).success).toBe(false);
  });

  it("keeps proximity inside the cosine range", () => {
    // A similarity above 1 can never be met, which silently disables the gate.
    expect(policyPatchSchema.safeParse({ minProximity: 1.5 }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ minProximity: 1 }).success).toBe(true);
  });

  it("refuses a zero proximity bar", () => {
    // At 0 every turn clears layer 1 and the paid classifier is spent on all of
    // them — the opposite failure to the word list's, and just as invisible.
    expect(policyPatchSchema.safeParse({ minProximity: 0 }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ minProximity: 0.01 }).success).toBe(true);
  });

  it("rejects a patch naming only fields that no longer exist", () => {
    // Unknown keys are stripped, so a patch of nothing but retired fields
    // collapses to `{}` and the empty-patch refine rejects it. Worth pinning
    // down: during a rollout a browser can still be running the editor build
    // that sent `minPersistence`/`minDiversity`, and a 400 is the right answer
    // to that — the alternative is a version bump that splits the analytics
    // window while changing nothing at all.
    expect(policyPatchSchema.safeParse({ minPersistence: 0.3 }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ minDiversity: 2 }).success).toBe(false);
  });

  it("refuses a zero match-similarity threshold", () => {
    // At 0 every vector query is a hit, which destroys the "nothing in the
    // catalogue fits" outcome the empty-search path depends on.
    expect(policyPatchSchema.safeParse({ minMatchSimilarity: 0 }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ minMatchSimilarity: 0.01 }).success).toBe(true);
  });

  it("refuses zero offers per window", () => {
    // Disabling offers should be done by raising thresholds, not through a
    // setting that reads as a count.
    expect(policyPatchSchema.safeParse({ maxOffersPerWindow: 0 }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ maxOffersPerWindow: 1 }).success).toBe(true);
  });

  it("requires at least one qualifying turn", () => {
    expect(policyPatchSchema.safeParse({ minQualifyingTurns: 0 }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ minQualifyingTurns: 1 }).success).toBe(true);
  });

  it("allows a zero-day cooldown but not a negative one", () => {
    // Zero is meaningful — it disables cross-window suppression entirely.
    expect(policyPatchSchema.safeParse({ reofferCooldownDays: 0 }).success).toBe(true);
    expect(policyPatchSchema.safeParse({ reofferCooldownDays: -1 }).success).toBe(false);
  });

  it("rejects non-integers where the field counts things", () => {
    expect(policyPatchSchema.safeParse({ minQualifyingTurns: 1.5 }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ maxResults: 2.5 }).success).toBe(false);
  });

  it("rejects an unknown proactive tier", () => {
    expect(policyPatchSchema.safeParse({ proactiveTierFloor: "everything" }).success).toBe(false);
    expect(policyPatchSchema.safeParse({ proactiveTierFloor: "freely" }).success).toBe(true);
  });

  it("accepts the seeded low-threshold defaults", () => {
    // The values the migration and seedSuggestionPolicy actually insert. If a
    // bound ever excluded the shipped default, the editor would reject the row
    // it was handed.
    expect(
      policyPatchSchema.safeParse({
        minProximity: 0.28,
        minQualifyingTurns: 1,
        minMatchSimilarity: 0.3,
        maxResults: 10,
        maxOffersPerWindow: 1,
        reofferCooldownDays: 7,
        proactiveTierFloor: "freely",
        useUnreviewedCues: false,
      }).success,
    ).toBe(true);
  });
});
