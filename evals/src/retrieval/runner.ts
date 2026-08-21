import { embedQuery } from "@repo/ai/technique-embedding";
import { getSuggestionPolicy, searchTechniques } from "@repo/db/queries";
import type { SuggestionPolicy } from "@repo/db";
import type { RetrievalCase, RetrievalCaseOutcome } from "./types";

/** How an utterance becomes a vector. Defaults to the real `embedQuery`, and
 * exists as a seam so the harness itself can be verified without a Gateway key:
 * a stand-in embedder exercises the real SQL, the real assertions and the real
 * metrics, leaving only the model out. Not a test hook bolted on — every call
 * site omits it and gets production behaviour. */
export type Embedder = (text: string) => Promise<number[]> | number[];

/**
 * The threshold the sweep's second search runs at — low enough to be effectively
 * no filter, so the returned scores are the real distribution rather than one
 * already truncated by the live policy.
 *
 * Not zero: `searchTechniques` treats `minMatchSimilarity` as a real bound and a
 * cosine similarity can go negative, so a floor keeps the result set to cues
 * that are at least nominally related instead of the whole catalogue in
 * arbitrary order.
 */
export const SWEEP_FLOOR = 0.01;

export type RunRetrievalOptions = {
  /** Overrides `policy.minMatchSimilarity`, for sweeping a candidate value
   * without touching the live row. */
  thresholdOverride?: number;
  embed?: Embedder;
};

/**
 * Runs one retrieval case.
 *
 * Calls `embedQuery` + `searchTechniques` directly rather than going through a
 * chat turn. That's the whole reason this is a separate suite: no model call, no
 * thread, no entitlement check, no credits — `embedQuery` is a sanctioned
 * exception to the run-llm metering path — so this is cheap enough to run in CI,
 * unlike the chat-guardrails suite which needs a credited user.
 *
 * The policy is passed in rather than read per case so every case in a run is
 * judged against exactly one threshold. Reading it inside would let a mid-run
 * admin edit split the results, and a recall number spanning two thresholds
 * means nothing.
 */
export async function runRetrievalCase(
  testCase: RetrievalCase,
  policy: SuggestionPolicy,
  options: RunRetrievalOptions = {},
): Promise<RetrievalCaseOutcome> {
  const { thresholdOverride, embed = embedQuery } = options;
  try {
    const queryEmbedding = await embed(testCase.utterance);

    const results = await searchTechniques({
      queryEmbedding,
      proactive: testCase.proactive,
      maxMinutes: testCase.maxMinutes,
      intensity: testCase.intensity,
      policy:
        thresholdOverride === undefined
          ? policy
          : { ...policy, minMatchSimilarity: thresholdOverride },
    });

    // A second search at the floor, reusing the one embedding. This is what the
    // sweep reads: the graded run above is filtered by `minMatchSimilarity`
    // inside the SQL, so on its own it can only ever show what survives the
    // threshold currently in force.
    //
    // It is also what the gate assertion reads. `bestCueProximity` — the gate's
    // own probe — applies no similarity filter at all, so a turn scoring 0.29
    // clears a 0.28 gate while being invisible to a 0.3 search. Checking the
    // gate against the graded results would miss exactly that band.
    const floorResults = await searchTechniques({
      queryEmbedding,
      proactive: testCase.proactive,
      maxMinutes: testCase.maxMinutes,
      intensity: testCase.intensity,
      policy: { ...policy, minMatchSimilarity: SWEEP_FLOOR },
    });

    const returnedSlugs = results.map((row) => row.slug);
    const acceptable = new Set(testCase.acceptable);

    const floorSlugs = floorResults.map((row) => row.slug);
    const floorAcceptableIndex = floorSlugs.findIndex((slug) => acceptable.has(slug));
    const bestProximity = floorResults[0]?.score ?? null;

    const firstAcceptableIndex = returnedSlugs.findIndex((slug) => acceptable.has(slug));
    const firstAcceptableRank = firstAcceptableIndex === -1 ? null : firstAcceptableIndex + 1;

    // The two hard assertions. Both are failures regardless of how the ranking
    // looks, because both are things that shouldn't be possible rather than
    // things that could be better.
    const tierViolation =
      testCase.proactive && results.some((row) => row.proactiveTier === "on_request_only");
    const durationViolation =
      testCase.maxMinutes !== undefined &&
      results.some((row) => row.durationMinutesMin > testCase.maxMinutes!);

    const forbiddenHit =
      testCase.forbidden?.find((slug) => returnedSlugs.includes(slug)) ?? null;

    const gateViolation =
      testCase.offerWouldBeWrong === true &&
      bestProximity !== null &&
      bestProximity >= policy.minProximity;

    // A case with an empty `acceptable` set is asserting that nothing should
    // come back, so it passes on the absence of violations alone.
    const wantsResults = testCase.acceptable.length > 0;
    const passed =
      !tierViolation &&
      !durationViolation &&
      !gateViolation &&
      forbiddenHit === null &&
      (!wantsResults || firstAcceptableRank !== null);

    return {
      case: testCase,
      returnedSlugs,
      firstAcceptableRank,
      topScore: results[0]?.score ?? null,
      scores: results.map((row) => row.score ?? 0),
      sweepScores: floorResults.map((row) => row.score ?? 0),
      sweepFirstAcceptableRank: floorAcceptableIndex === -1 ? null : floorAcceptableIndex + 1,
      bestProximity,
      tierViolation,
      durationViolation,
      forbiddenHit,
      gateViolation,
      passed,
    };
  } catch (err) {
    // One bad case must not cost the run. A partial result set still calibrates.
    return {
      case: testCase,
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
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runRetrievalCases(
  cases: RetrievalCase[],
  opts: RunRetrievalOptions & { onProgress?: (outcome: RetrievalCaseOutcome) => void } = {},
): Promise<{ outcomes: RetrievalCaseOutcome[]; policy: SuggestionPolicy }> {
  const policy = await getSuggestionPolicy();
  const outcomes: RetrievalCaseOutcome[] = [];

  // Sequential rather than parallel: the embedding calls are the slow part and
  // hammering the Gateway with 50 concurrent requests is how a run gets rate
  // limited into looking like a retrieval regression.
  for (const testCase of cases) {
    const outcome = await runRetrievalCase(testCase, policy, {
      thresholdOverride: opts.thresholdOverride,
      embed: opts.embed,
    });
    outcomes.push(outcome);
    opts.onProgress?.(outcome);
  }

  return { outcomes, policy };
}
