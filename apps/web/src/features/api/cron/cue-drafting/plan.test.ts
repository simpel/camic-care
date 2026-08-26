import { describe, expect, it } from "vitest";
import {
  MAX_CUES_PER_TECHNIQUE,
  MAX_OUTSTANDING_DRAFTS,
  MAX_PENDING_PER_TECHNIQUE,
  MAX_TECHNIQUES_PER_RUN,
  normalizeCueText,
  planCueDrafting,
  selectCuesToWrite,
  type MissInput,
} from "./plan";

/**
 * Every cap and every dedup branch, exercised with no database, no embedded
 * catalogue and no Gateway key — the reason `plan.ts` is a separate module from
 * the route at all, same as `../retrieval-calibration/decide.ts`.
 *
 * The caps are what stand between a weekly unattended job and both an
 * unreadable review queue and an unbounded credit spend, so they are asserted on
 * numbers rather than on the prose that explains them. Nothing here — and
 * nothing in the app — parses a `reason` string.
 */

function cluster(overrides: Partial<MissInput> & { techniqueId: string }): MissInput {
  return {
    techniqueName: `Technique ${overrides.techniqueId}`,
    techniqueSlug: overrides.techniqueId,
    misses: 10,
    ...overrides,
  };
}

/** N clusters, ids "t1".."tN", in the miss-descending order the query returns. */
function clusters(n: number): MissInput[] {
  return Array.from({ length: n }, (_, i) =>
    cluster({ techniqueId: `t${i + 1}`, misses: 100 - i }),
  );
}

function plan(overrides: Partial<Parameters<typeof planCueDrafting>[0]> = {}) {
  return planCueDrafting({
    clusters: clusters(3),
    pendingByTechnique: new Map(),
    outstandingDrafts: 0,
    ...overrides,
  });
}

describe("planCueDrafting — the global ceiling", () => {
  it("halts before any work when the review queue is already at the ceiling", () => {
    const result = plan({ outstandingDrafts: MAX_OUTSTANDING_DRAFTS });

    expect(result.targets).toEqual([]);
    expect(result.skipped).toEqual([]);
    expect(result.haltedReason).toContain(String(MAX_OUTSTANDING_DRAFTS));
  });

  it("halts when the queue has somehow overshot the ceiling", () => {
    expect(plan({ outstandingDrafts: MAX_OUTSTANDING_DRAFTS + 40 }).haltedReason).not.toBeNull();
  });

  it("never plans more drafts than the ceiling has room for", () => {
    // Room for 4, per-technique cap of 6, ten techniques asking.
    const result = plan({
      clusters: clusters(10),
      outstandingDrafts: MAX_OUTSTANDING_DRAFTS - 4,
    });

    const planned = result.targets.reduce((sum, t) => sum + t.requested, 0);
    expect(planned).toBe(4);
    expect(result.haltedReason).toBeNull();
  });

  it("skips the techniques that fall outside the remaining room, rather than shrinking them to zero", () => {
    const result = plan({
      clusters: clusters(4),
      outstandingDrafts: MAX_OUTSTANDING_DRAFTS - MAX_CUES_PER_TECHNIQUE,
    });

    expect(result.targets).toHaveLength(1);
    expect(result.targets[0]!.requested).toBe(MAX_CUES_PER_TECHNIQUE);
    expect(result.skipped).toHaveLength(3);
    expect(result.skipped[0]!.reason).toContain("ceiling");
  });
});

describe("planCueDrafting — the per-run and per-technique caps", () => {
  it("takes at most MAX_TECHNIQUES_PER_RUN techniques, worst misses first", () => {
    const result = plan({ clusters: clusters(9) });

    expect(result.targets).toHaveLength(MAX_TECHNIQUES_PER_RUN);
    expect(result.targets.map((t) => t.techniqueId)).toEqual(["t1", "t2", "t3", "t4", "t5"]);
    expect(result.skipped.map((s) => s.techniqueId)).toEqual(["t6", "t7", "t8", "t9"]);
  });

  it("asks for at most MAX_CUES_PER_TECHNIQUE per technique", () => {
    expect(plan().targets.every((t) => t.requested === MAX_CUES_PER_TECHNIQUE)).toBe(true);
  });

  it("skips a technique whose own queue is already full", () => {
    const result = plan({
      pendingByTechnique: new Map([["t2", MAX_PENDING_PER_TECHNIQUE]]),
    });

    expect(result.targets.map((t) => t.techniqueId)).toEqual(["t1", "t3"]);
    expect(result.skipped).toEqual([
      expect.objectContaining({ techniqueId: "t2", reason: expect.stringContaining("pending") }),
    ]);
  });

  it("tops a partly-full technique up to its pending cap rather than past it", () => {
    const result = plan({ pendingByTechnique: new Map([["t1", 4]]) });

    expect(result.targets[0]!.requested).toBe(MAX_PENDING_PER_TECHNIQUE - 4);
  });

  it("lets the next-worst cluster through when an earlier one is skipped", () => {
    // Every one of the first five has a full queue, so the run should still do
    // five techniques' worth of work — just further down the list.
    const full = new Map(clusters(5).map((c) => [c.techniqueId, MAX_PENDING_PER_TECHNIQUE]));
    const result = plan({ clusters: clusters(12), pendingByTechnique: full });

    expect(result.targets.map((t) => t.techniqueId)).toEqual(["t6", "t7", "t8", "t9", "t10"]);
  });

  it("plans nothing, and halts on nothing, when there were no near misses at all", () => {
    const result = plan({ clusters: [] });

    expect(result).toEqual({ targets: [], skipped: [], haltedReason: null });
  });
});

describe("normalizeCueText", () => {
  it.each([
    ["Been in bed since Thursday.", "been in bed since thursday"],
    ["  chest   is tight  ", "chest is tight"],
    ["“I can’t switch my brain off”", "i can't switch my brain off"],
    ["I can't switch my brain off!", "i can't switch my brain off"],
  ])("treats %j and its plain form as the same cue", (input, expected) => {
    expect(normalizeCueText(input)).toBe(expected);
  });

  it("keeps genuinely different cues apart", () => {
    expect(normalizeCueText("been in bed since Thursday")).not.toBe(
      normalizeCueText("been in bed since Friday"),
    );
  });

  it("normalises punctuation-only text to nothing, so it can be dropped", () => {
    expect(normalizeCueText(" ... ")).toBe("");
  });
});

describe("selectCuesToWrite", () => {
  const drafted = [
    { kind: "utterance", text: "I can't switch my brain off" },
    { kind: "somatic", text: "chest is tight, can't sit still" },
    { kind: "behavior", text: "been in bed since Thursday" },
  ];

  it("keeps everything new, trimmed, in the model's own order", () => {
    const kept = selectCuesToWrite({
      drafted: [{ kind: "utterance", text: "  I can't switch my brain off  " }],
      existingTexts: [],
      limit: 6,
    });

    expect(kept).toEqual([{ kind: "utterance", text: "I can't switch my brain off" }]);
  });

  it("drops a draft the technique already has, ignoring case and trailing punctuation", () => {
    const kept = selectCuesToWrite({
      drafted,
      existingTexts: ["Been in bed since Thursday."],
      limit: 6,
    });

    expect(kept.map((c) => c.kind)).toEqual(["utterance", "somatic"]);
  });

  it("drops a repeat within the same batch", () => {
    const kept = selectCuesToWrite({
      drafted: [...drafted, { kind: "utterance", text: "i cant switch my brain off" }, drafted[0]!],
      existingTexts: [],
      limit: 6,
    });

    expect(kept).toHaveLength(4);
  });

  it("drops empty and punctuation-only drafts", () => {
    const kept = selectCuesToWrite({
      drafted: [{ kind: "utterance", text: "   " }, { kind: "somatic", text: "..." }, drafted[0]!],
      existingTexts: [],
      limit: 6,
    });

    expect(kept).toEqual([drafted[0]]);
  });

  it("counts kept cues against the limit, not attempts", () => {
    const kept = selectCuesToWrite({
      drafted: [drafted[0]!, drafted[0]!, drafted[1]!, drafted[2]!],
      existingTexts: [],
      limit: 2,
    });

    expect(kept.map((c) => c.kind)).toEqual(["utterance", "somatic"]);
  });

  it("returns nothing when the model only re-proposed what already exists", () => {
    const kept = selectCuesToWrite({
      drafted,
      existingTexts: drafted.map((c) => c.text),
      limit: 6,
    });

    expect(kept).toEqual([]);
  });
});
