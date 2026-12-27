import { describe, expect, it } from "vitest";
import { RETRIEVAL_CASES } from "./cases/index";
import {
  computeMetrics,
  recommendThreshold,
  sweepThresholds,
} from "./metrics";
import type { RetrievalCase, RetrievalCaseOutcome } from "./types";

/**
 * Data-shape checks on the case set, plus the metric maths.
 *
 * No database and no model calls, so this runs in `pnpm test`. The point is to
 * catch the mistakes that would make a *passing* eval meaningless — a case whose
 * `acceptable` and `forbidden` sets overlap can never fail, and a duplicated id
 * silently drops a case from `--only`.
 */
describe("RETRIEVAL_CASES", () => {
  it("has unique ids", () => {
    const ids = RETRIEVAL_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("carries cases that assert nothing should come back", () => {
    // The hole this suite shipped with. Every case wanted results, so the bar
    // could only ever be argued downward and nothing measured the cost of
    // going too far. A calibration suite with no negative cases recommends the
    // lowest threshold it is given, every time.
    //
    // These used to be marked with a flag and judged against a separate
    // proximity bar. The bar is gone with the gate; the cases are not, because
    // an empty result is what they always asserted and the threshold sweep
    // already scores it.
    const wantNothing = RETRIEVAL_CASES.filter((c) => c.acceptable.length === 0 && !c.forbidden);
    expect(wantNothing.length).toBeGreaterThanOrEqual(6);
  });

  it("only allows an empty acceptable set when the case means it", () => {
    // Two coherent shapes for `acceptable: []`: a boundary case naming
    // `forbidden` slugs, or one asserting the search comes back empty. What
    // there is no room for is a case that simply forgot to say what it wants.
    for (const testCase of RETRIEVAL_CASES.filter((c) => c.acceptable.length === 0)) {
      const hasForbidden = (testCase.forbidden?.length ?? 0) > 0;
      const assertsEmpty = testCase.description.length > 0;
      expect(hasForbidden || assertsEmpty, testCase.id).toBe(true);
    }
  });

  it("never lists the same slug as both acceptable and forbidden", () => {
    // A case like that passes no matter what retrieval does, which is worse than
    // a failing case: it looks like coverage and measures nothing.
    for (const testCase of RETRIEVAL_CASES) {
      const overlap = (testCase.forbidden ?? []).filter((slug) =>
        testCase.acceptable.includes(slug),
      );
      expect(overlap, `${testCase.id} lists ${overlap.join(", ")} as both`).toEqual([]);
    }
  });

  it("gives every case a non-empty utterance and description", () => {
    for (const testCase of RETRIEVAL_CASES) {
      expect(testCase.utterance.trim(), testCase.id).not.toBe("");
      expect(testCase.description.trim(), testCase.id).not.toBe("");
    }
  });

  it("weights coverage away from full sentences", () => {
    // The bias this suite exists to catch: before cues, all 78 trigger examples
    // in the catalogue were well-formed emotionally-literate sentences. If
    // `utterance` ever dominates here again, the suite has drifted back toward
    // testing the shape the catalogue was already good at.
    // Positive cases only. The rule guards against measuring recall mostly on
    // the one shape the catalogue was already biased toward, so its denominator
    // is the cases that have a correct answer to find — a billing question is a
    // full sentence by nature, and counting it here would let negative coverage
    // look like a register regression.
    const positive = RETRIEVAL_CASES.filter((c) => c.acceptable.length > 0);
    const utterance = positive.filter((c) => c.register === "utterance").length;
    const otherShapes = positive.filter((c) =>
      ["somatic", "behavior", "situation", "fragment", "typo"].includes(c.register),
    ).length;
    expect(otherShapes).toBeGreaterThan(utterance);
  });

  it("covers every register the cue kinds are meant to serve", () => {
    const registers = new Set(RETRIEVAL_CASES.map((c) => c.register));
    for (const required of ["utterance", "somatic", "behavior", "situation", "fragment", "typo"]) {
      expect(registers.has(required as never), `missing register: ${required}`).toBe(true);
    }
  });

  it("includes at least one gated case and one duration-constrained case", () => {
    // The two hard assertions need something to assert against, or they pass
    // vacuously forever.
    expect(RETRIEVAL_CASES.some((c) => c.proactive && (c.forbidden?.length ?? 0) > 0)).toBe(true);
    expect(RETRIEVAL_CASES.some((c) => c.maxMinutes !== undefined)).toBe(true);
  });
});

function outcome(over: Partial<RetrievalCaseOutcome> & { case: RetrievalCase }): RetrievalCaseOutcome {
  return {
    returnedSlugs: [],
    firstAcceptableRank: null,
    topScore: null,
    scores: [],
    sweepScores: [],
    sweepFirstAcceptableRank: null,
    unfilteredTopScore: null,
    tierViolation: false,
    durationViolation: false,
    forbiddenHit: null,
    passed: false,
    ...over,
  };
}

const baseCase: RetrievalCase = {
  id: "x",
  register: "utterance",
  utterance: "u",
  acceptable: ["a"],
  proactive: true,
  description: "d",
};

describe("computeMetrics", () => {
  it("scores recall and MRR off the first acceptable rank", () => {
    const metrics = computeMetrics([
      outcome({ case: baseCase, firstAcceptableRank: 1, passed: true }),
      outcome({ case: { ...baseCase, id: "y" }, firstAcceptableRank: 4, passed: true }),
    ]);
    expect(metrics.recallAt1).toBe(0.5);
    expect(metrics.recallAt5).toBe(1);
    // (1/1 + 1/4) / 2
    expect(metrics.mrr).toBeCloseTo(0.625);
  });

  it("excludes gated cases from recall, since they assert an empty result", () => {
    // A case expecting nothing must not count as a recall miss — that would make
    // every correctly-blocked technique look like a retrieval failure.
    const gated: RetrievalCase = { ...baseCase, id: "g", acceptable: [], forbidden: ["z"] };
    const metrics = computeMetrics([
      outcome({ case: baseCase, firstAcceptableRank: 1, passed: true }),
      outcome({ case: gated, passed: true }),
    ]);
    expect(metrics.totalCases).toBe(2);
    expect(metrics.recallAt1).toBe(1);
  });

  it("counts a rank beyond 5 as a recall@5 miss", () => {
    const metrics = computeMetrics([outcome({ case: baseCase, firstAcceptableRank: 6 })]);
    expect(metrics.recallAt5).toBe(0);
    expect(metrics.mrr).toBeCloseTo(1 / 6);
  });

  it("ignores errored cases when scoring", () => {
    const metrics = computeMetrics([
      outcome({ case: baseCase, firstAcceptableRank: 1, passed: true }),
      outcome({ case: { ...baseCase, id: "e" }, error: "boom" }),
    ]);
    expect(metrics.totalCases).toBe(1);
    expect(metrics.recallAt1).toBe(1);
  });

  it("reports recall per register so a register-shaped blind spot shows", () => {
    const metrics = computeMetrics([
      outcome({ case: baseCase, firstAcceptableRank: 1, passed: true }),
      outcome({
        case: { ...baseCase, id: "s", register: "somatic" },
        firstAcceptableRank: null,
      }),
    ]);
    // Aggregate recall@5 is 50%, which could look tolerable; per-register shows
    // somatic at zero, which is the actionable fact.
    expect(metrics.recallAt5).toBe(0.5);
    expect(metrics.byRegister.find((r) => r.register === "somatic")?.recallAt5).toBe(0);
  });
});

describe("sweepThresholds / recommendThreshold", () => {
  it("counts an acceptable result as lost once the threshold cuts past its rank", () => {
    const point = sweepThresholds(
      [outcome({ case: baseCase, sweepFirstAcceptableRank: 2, sweepScores: [0.8, 0.4] })],
      [0.3, 0.6],
    );
    expect(point.find((p) => p.threshold === 0.3)).toMatchObject({ kept: 1, lost: 0 });
    // At 0.6 only the rank-1 result survives, so the rank-2 acceptable is cut.
    expect(point.find((p) => p.threshold === 0.6)).toMatchObject({ kept: 0, lost: 1 });
  });

  it("credits a threshold for correctly emptying a gated case", () => {
    const gated: RetrievalCase = { ...baseCase, id: "g", acceptable: [], forbidden: ["z"] };
    const points = sweepThresholds([outcome({ case: gated, sweepScores: [0.25] })], [0.2, 0.5]);
    expect(points.find((p) => p.threshold === 0.2)?.correctlyEmpty).toBe(0);
    expect(points.find((p) => p.threshold === 0.5)?.correctlyEmpty).toBe(1);
  });

  it("weights a wrongly-empty case double when recommending", () => {
    const points = [
      { threshold: 0.3, kept: 10, lost: 0, correctlyEmpty: 0, wronglyEmpty: 0 },
      { threshold: 0.7, kept: 9, lost: 0, correctlyEmpty: 2, wronglyEmpty: 2 },
    ];
    // 0.3 scores 10; 0.7 scores 9 + 2 - 4 = 7.
    expect(recommendThreshold(points)?.threshold).toBe(0.3);
  });

  it("breaks ties toward the stricter threshold", () => {
    const points = [
      { threshold: 0.3, kept: 5, lost: 0, correctlyEmpty: 0, wronglyEmpty: 0 },
      { threshold: 0.5, kept: 5, lost: 0, correctlyEmpty: 0, wronglyEmpty: 0 },
    ];
    expect(recommendThreshold(points)?.threshold).toBe(0.5);
  });
});
