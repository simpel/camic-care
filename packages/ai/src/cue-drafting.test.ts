import { describe, expect, it, vi } from "vitest";

/**
 * Same mocking convention (and the same reason) as `@repo/db`'s
 * `technique-search.test.ts`: `cue-drafting.ts` imports the real Prisma
 * singleton and `run-llm.ts` at module load, and neither is reachable from the
 * pure function under test.
 */
vi.mock("@repo/db", () => ({ prisma: {} }));
vi.mock("./run-llm", () => ({ runGenerateObject: vi.fn() }));

const { DEFAULT_DRAFT_COUNT, draftSpread } = await import("./cue-drafting");

describe("draftSpread", () => {
  // The load-bearing case. The CLI script asks for no particular count, which
  // means `DEFAULT_DRAFT_COUNT`, and its prompt has to stay the one it sent
  // before the generation moved out of `scripts/draft-cues.ts` — a spread that
  // rounded differently here would silently reword a prompt whose output a
  // human has been calibrating their eye against.
  it("reproduces the original 4/3/3/2 spread at the default count", () => {
    expect(DEFAULT_DRAFT_COUNT).toBe(12);
    expect(draftSpread(DEFAULT_DRAFT_COUNT)).toEqual({
      utterance: 4,
      somatic: 3,
      behavior: 3,
      situation: 2,
    });
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 24])("allocates exactly %i cues", (count) => {
    const spread = draftSpread(count);
    expect(Object.values(spread).reduce((a, b) => a + b, 0)).toBe(count);
  });

  // The cron's per-technique cap is 6, so this is the shape it actually sends.
  // A small ask must stay a *mix*: four utterances would leave the somatic and
  // behavioural registers — the two the catalogue was originally missing
  // entirely — uncovered on exactly the techniques people can't find.
  it("keeps every register represented at the cron's cap of 6", () => {
    expect(draftSpread(6)).toEqual({ utterance: 2, somatic: 2, behavior: 1, situation: 1 });
  });

  it("never returns a negative allocation, whatever it is handed", () => {
    for (const count of [-5, 0, 1]) {
      expect(Object.values(draftSpread(count)).every((n) => n >= 0)).toBe(true);
    }
  });

  it("favours the utterance-first ratio as the count grows", () => {
    const spread = draftSpread(24);
    expect(spread.utterance).toBeGreaterThanOrEqual(spread.somatic);
    expect(spread.somatic).toBeGreaterThanOrEqual(spread.situation);
  });
});
