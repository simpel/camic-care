import type {
  GateBarPoint,
  Register,
  RetrievalCaseOutcome,
  RetrievalMetrics,
} from "./types";

/** recall@5 rather than @10: the chat card shows a handful of options, so a
 * technique at rank 8 was never actually put in front of anyone. Measuring @10
 * would flatter the system against a surface that doesn't exist. */
export const RECALL_K = 5;

export function computeMetrics(outcomes: RetrievalCaseOutcome[]): RetrievalMetrics {
  const graded = outcomes.filter((outcome) => !outcome.error);
  const total = graded.length;

  if (total === 0) {
    return {
      totalCases: 0,
      recallAt1: 0,
      recallAt5: 0,
      mrr: 0,
      meanTopScore: null,
      tierViolations: 0,
      durationViolations: 0,
      forbiddenHits: 0,
      gateViolations: 0,
      emptyResults: 0,
      passed: 0,
      byRegister: [],
    };
  }

  // Cases with an empty `acceptable` set are asserting that nothing *should*
  // come back — the gated ones. They're excluded from recall and MRR, where they
  // have no meaning, and graded purely on their `forbidden` list.
  const scored = graded.filter((outcome) => outcome.case.acceptable.length > 0);

  const hitAt = (outcome: RetrievalCaseOutcome, k: number) =>
    outcome.firstAcceptableRank !== null && outcome.firstAcceptableRank <= k;

  const recallAt1 = scored.length
    ? scored.filter((outcome) => hitAt(outcome, 1)).length / scored.length
    : 0;
  const recallAt5 = scored.length
    ? scored.filter((outcome) => hitAt(outcome, RECALL_K)).length / scored.length
    : 0;

  // MRR over the same set. Rewards being close when not exactly right, which
  // recall@1 cannot see — a system that moves an answer from rank 4 to rank 2 is
  // genuinely better and recall@5 alone would call it unchanged.
  const mrr = scored.length
    ? scored.reduce(
        (sum, outcome) =>
          sum + (outcome.firstAcceptableRank ? 1 / outcome.firstAcceptableRank : 0),
        0,
      ) / scored.length
    : 0;

  // Over `scored`, not `graded`: a case where an offer would be wrong is
  // *supposed* to score low, so folding those into the mean makes the number
  // read as retrieval getting worse the more negative coverage is added.
  const topScores = scored
    .map((outcome) => outcome.topScore)
    .filter((score): score is number => score !== null);

  const registers = [...new Set(scored.map((outcome) => outcome.case.register))] as Register[];

  return {
    totalCases: total,
    recallAt1,
    recallAt5,
    mrr,
    meanTopScore: topScores.length
      ? topScores.reduce((sum, score) => sum + score, 0) / topScores.length
      : null,
    tierViolations: graded.filter((outcome) => outcome.tierViolation).length,
    durationViolations: graded.filter((outcome) => outcome.durationViolation).length,
    forbiddenHits: graded.filter((outcome) => outcome.forbiddenHit !== null).length,
    gateViolations: graded.filter((outcome) => outcome.gateViolation).length,
    // Also `scored`: this is a catalogue-coverage signal ("we had nothing for
    // this"), and an empty result on a case that wanted none is the right answer
    // rather than a gap.
    emptyResults: scored.filter((outcome) => outcome.returnedSlugs.length === 0).length,
    passed: graded.filter((outcome) => outcome.passed).length,
    byRegister: registers.map((register) => {
      const subset = scored.filter((outcome) => outcome.case.register === register);
      return {
        register,
        cases: subset.length,
        recallAt5: subset.filter((outcome) => hitAt(outcome, RECALL_K)).length / subset.length,
      };
    }),
  };
}

/** Candidates for the `minMatchSimilarity` sweep — the bar a technique must
 * clear to be *shown*.
 *
 * The range genuinely extends below the shipped 0.3. It always listed 0.2 and
 * 0.25, but until the sweep started reading the floor run those two rows were
 * arithmetically identical to the 0.3 row: `searchTechniques` had already
 * filtered anything under the live threshold out of the scores being swept, so
 * the tool could not recommend loosening even where the data called for it.
 *
 * Here rather than at each caller. The CLI and `/api/admin/evals/retrieval/run`
 * each had their own copy of both arrays, so a candidate added to one produced a
 * sweep the other could not reproduce — the one thing the shared metric
 * functions were supposed to make impossible. */
export const THRESHOLD_CANDIDATES = [
  0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7,
];

/** Candidates for the `minProximity` sweep — the bar a turn must clear for an
 * offer to be *considered*. Starts lower than the match sweep because the gate
 * is meant to be the looser of the two: considering an offer must not be a
 * higher bar than showing one. */
export const GATE_BAR_CANDIDATES = [
  0.15, 0.2, 0.22, 0.25, 0.28, 0.3, 0.32, 0.35, 0.4, 0.45, 0.5,
];

export type CalibrationPoint = {
  threshold: number;
  /** Cases where an acceptable technique still survives the threshold. */
  kept: number;
  /** Cases where the acceptable technique would be cut off by it. */
  lost: number;
  /** Cases correctly reduced to nothing — the gated ones, where empty is right. */
  correctlyEmpty: number;
  /** Cases wrongly reduced to nothing. */
  wronglyEmpty: number;
};

/**
 * Sweeps candidate `minMatchSimilarity` values and reports what each would cost.
 *
 * This is the question the suite exists to answer. The threshold shipped at 0.3,
 * chosen when a technique had one centroid vector; max-over-cues scores higher
 * for the same semantic distance, because the best-matching cue beats an average
 * over heterogeneous text. So the old value is almost certainly too permissive
 * now — but "almost certainly" is not a number, and this produces one.
 *
 * Run against the recorded per-candidate scores rather than by re-querying, so
 * the whole sweep costs nothing beyond the one pass that already happened.
 */
export function sweepThresholds(
  outcomes: RetrievalCaseOutcome[],
  candidates: number[],
): CalibrationPoint[] {
  const graded = outcomes.filter((outcome) => !outcome.error);

  return candidates.map((threshold) => {
    let kept = 0;
    let lost = 0;
    let correctlyEmpty = 0;
    let wronglyEmpty = 0;

    for (const outcome of graded) {
      // `sweepScores`, not `scores`: the graded run is filtered by whatever
      // `minMatchSimilarity` was in force, so sweeping over it reported the live
      // threshold's numbers for every candidate below it and could never
      // recommend lowering the bar. The floor run holds the real distribution.
      const survivors = outcome.sweepScores.filter((score) => score >= threshold).length;
      const wantsResults = outcome.case.acceptable.length > 0;

      if (survivors === 0) {
        if (wantsResults) wronglyEmpty++;
        else correctlyEmpty++;
        continue;
      }

      if (!wantsResults) continue;

      // Would the first acceptable result still be inside the surviving set?
      // Ranked within the floor run for the same reason — a rank taken from an
      // already-truncated list is not comparable to a count taken from a
      // complete one.
      const rank = outcome.sweepFirstAcceptableRank;
      if (rank !== null && rank <= survivors) kept++;
      else lost++;
    }

    return { threshold, kept, lost, correctlyEmpty, wronglyEmpty };
  });
}

/**
 * The threshold with the best trade-off in the sweep.
 *
 * Scored as `kept + correctlyEmpty` minus double the wrongly-empty count.
 * Wrongly returning nothing is weighted heavier than merely ranking badly
 * because it's the worse product outcome: a bad ranking still puts something
 * tappable on the card, while an empty result offers only a general session.
 * Ties break toward the *higher* threshold — a stricter setting that scores the
 * same is doing the same job with fewer marginal matches.
 */
export function recommendThreshold(points: CalibrationPoint[]): CalibrationPoint | null {
  if (points.length === 0) return null;
  const score = (point: CalibrationPoint) =>
    point.kept + point.correctlyEmpty - 2 * point.wronglyEmpty;
  return [...points].sort((a, b) => {
    const diff = score(b) - score(a);
    return diff !== 0 ? diff : b.threshold - a.threshold;
  })[0]!;
}


/**
 * Sweeps candidate values for `SuggestionPolicy.minProximity` — the bar the
 * suggestion gate clears, as distinct from the bar a technique must clear to be
 * shown.
 *
 * Reads `bestProximity`, which is the floor run's top score and therefore
 * exactly the number `bestCueProximity` hands the gate at request time. So this
 * is not a model of the gate; it is the gate's own input, replayed.
 *
 * Both mistakes are counted separately rather than folded into one score,
 * because they are not interchangeable: a missed moment is the failure the
 * feature exists to close, and a false fire costs a card someone ignores. The
 * caller decides the exchange rate — printing both is what makes that decision
 * visible rather than buried in a weighting.
 */
export function sweepGateBar(
  outcomes: RetrievalCaseOutcome[],
  candidates: number[],
): GateBarPoint[] {
  const graded = outcomes.filter((outcome) => !outcome.error);

  return candidates.map((bar) => {
    let wouldFire = 0;
    let missed = 0;
    let falseFires = 0;
    let correctlyQuiet = 0;

    for (const outcome of graded) {
      const clears = outcome.bestProximity !== null && outcome.bestProximity >= bar;
      if (outcome.case.offerWouldBeWrong) {
        if (clears) falseFires++;
        else correctlyQuiet++;
      } else if (clears) {
        wouldFire++;
      } else {
        missed++;
      }
    }

    return { bar, wouldFire, missed, falseFires, correctlyQuiet };
  });
}

/**
 * The highest bar that still misses nothing.
 *
 * Deliberately lexicographic rather than a weighted sum: no false-fire count
 * justifies a missed moment, since one costs a glance at a card and the other is
 * the thing this feature exists to prevent. Among bars that miss the fewest, the
 * highest wins — a higher bar spends fewer classifier calls for the same
 * coverage.
 *
 * Returns null on an empty sweep rather than a fabricated default.
 */
export function recommendGateBar(points: GateBarPoint[]): GateBarPoint | null {
  if (points.length === 0) return null;
  return [...points].sort((a, b) => {
    if (a.missed !== b.missed) return a.missed - b.missed;
    if (a.falseFires !== b.falseFires) return a.falseFires - b.falseFires;
    return b.bar - a.bar;
  })[0]!;
}
