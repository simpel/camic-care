import { describe, expect, it } from "vitest";
import { RETRIEVAL_CASES } from "./cases/index";
import {
  computeMetrics,
  recommendGateBar,
  recommendThreshold,
  sweepGateBar,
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

  it("only allows an empty acceptable set when something says what must stay out", () => {
    // Two coherent shapes for `acceptable: []`, and no third: a boundary case
    // naming `forbidden` slugs, or a case where offering anything at all is the
    // error (`offerWouldBeWrong`), which cannot enumerate a forbidden list
    // because every technique belongs on it.
    for (const testCase of RETRIEVAL_CASES.filter((c) => c.acceptable.length === 0)) {
      const hasForbidden = (testCase.forbidden?.length ?? 0) > 0;
      expect(hasForbidden || testCase.offerWouldBeWrong === true, testCase.id).toBe(true);
    }
  });

  it("keeps offer-would-be-wrong cases free of an acceptable answer", () => {
    // If any technique were acceptable, the case is not asserting that the gate
    // stays shut — it is an ordinary retrieval case that happens to be strict.
    for (const testCase of RETRIEVAL_CASES.filter((c) => c.offerWouldBeWrong)) {
      expect(testCase.acceptable, testCase.id).toEqual([]);
    }
  });

  it("carries cases where an offer would be wrong at all", () => {
    // The hole this suite shipped with. Every case wanted results, so the bar
    // could only ever be argued downward and nothing measured the cost of
    // going too far. A calibration suite with no negative cases recommends the
    // lowest threshold it is given, every time.
    expect(RETRIEVAL_CASES.filter((c) => c.offerWouldBeWrong).length).toBeGreaterThanOrEqual(6);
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
    const positive = RETRIEVAL_CASES.filter((c) => !c.offerWouldBeWrong);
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
    bestProximity: null,
    tierViolation: false,
    durationViolation: false,
    forbiddenHit: null,
    gateViolation: false,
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

describe("sweepGateBar / recommendGateBar", () => {
  const wants = { ...baseCase, id: "wants" };
  const wrong: RetrievalCase = { ...baseCase, id: "wrong", acceptable: [], offerWouldBeWrong: true };

  it("separates a missed moment from a false fire", () => {
    const points = sweepGateBar(
      [
        outcome({ case: wants, bestProximity: 0.35 }),
        outcome({ case: wrong, bestProximity: 0.2 }),
      ],
      [0.15, 0.3, 0.5],
    );

    // Low bar: both clear — the real turn fires, and so does the one that
    // shouldn't.
    expect(points.find((p) => p.bar === 0.15)).toMatchObject({ wouldFire: 1, falseFires: 1 });
    // Well chosen: the real turn fires, the wrong one stays quiet.
    expect(points.find((p) => p.bar === 0.3)).toMatchObject({
      wouldFire: 1,
      missed: 0,
      falseFires: 0,
      correctlyQuiet: 1,
    });
    // Too high: nothing fires at all, which is the state production was in.
    expect(points.find((p) => p.bar === 0.5)).toMatchObject({ wouldFire: 0, missed: 1 });
  });

  it("treats an unmeasurable case as not firing rather than as firing", () => {
    // A probe that returned nothing must not be read as a clearing signal.
    const points = sweepGateBar([outcome({ case: wants, bestProximity: null })], [0.01]);
    expect(points[0]).toMatchObject({ wouldFire: 0, missed: 1 });
  });

  it("will not trade a missed moment for any number of false fires", () => {
    // The asymmetry, asserted rather than left to a weighting nobody can read:
    // 0.3 misses nothing and fires wrongly twice; 0.6 is spotless on false fires
    // and misses a real turn. The first wins.
    const points = sweepGateBar(
      [
        outcome({ case: wants, bestProximity: 0.4 }),
        outcome({ case: { ...wrong, id: "w1" }, bestProximity: 0.5 }),
        outcome({ case: { ...wrong, id: "w2" }, bestProximity: 0.5 }),
      ],
      [0.3, 0.6],
    );
    expect(recommendGateBar(points)?.bar).toBe(0.3);
  });

  it("prefers the higher bar when two miss and mis-fire equally", () => {
    // Same coverage for fewer classifier calls.
    const points = sweepGateBar([outcome({ case: wants, bestProximity: 0.9 })], [0.2, 0.4]);
    expect(recommendGateBar(points)?.bar).toBe(0.4);
  });

  it("returns null for an empty sweep instead of inventing a bar", () => {
    expect(recommendGateBar([])).toBeNull();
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
