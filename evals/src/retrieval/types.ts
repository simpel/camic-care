/**
 * Data shapes for the **retrieval** eval — a sibling of `src/cases/`, not an
 * extension of it.
 *
 * That suite grades chat behaviour: it drives `executeChatTurn`, spends credits,
 * needs a credited user and a thread, and grades boolean assertions against one
 * turn's reply. This one grades retrieval directly — `embedQuery` +
 * `searchTechniques`, no model turn, no user, no credits — and its output is a
 * ranked list scored by metrics that only mean anything aggregated across cases.
 * Four structural mismatches, so four separate files rather than a discriminator
 * threaded through both.
 *
 * What this exists to answer: `SuggestionPolicy.minMatchSimilarity` shipped at
 * 0.3, a value chosen for the old single-centroid similarity. Max-over-cues
 * scores higher for the same semantic distance, so that number is a considered
 * guess until something measures it. `--calibrate` is that something.
 */

/**
 * The shape of language a case is written in.
 *
 * The whole reason cues have a `kind` is that every technique used to carry only
 * `utterance`-shaped trigger examples — well-formed, emotionally literate
 * sentences — while real messages arrive as body reports, behaviour reports, bare
 * circumstances and fragments. A suite that tested only full sentences would
 * confirm the bias it exists to catch, so the register is recorded per case and
 * reported per register.
 */
export type Register =
  | "utterance"
  | "somatic"
  | "behavior"
  | "situation"
  | "fragment"
  | "typo"
  | "constrained"
  | "gated";

export type RetrievalCase = {
  /** kebab-case, unique across every case file. */
  id: string;
  register: Register;
  /** What a person types. Hand-written synthetic text — never a real message. */
  utterance: string;
  /**
   * Slugs that count as correct.
   *
   * A *set*, not one answer, because several catalogue entries are legitimately
   * right for one utterance — "chest is tight, can't breathe" is served about
   * equally by Diaphragmatic Breathing and TIPP, and marking one wrong would
   * penalise a correct system. Keep these honest: adding a slug to make a case
   * pass is how a suite stops measuring anything.
   */
  acceptable: string[];
  /**
   * Slugs that must NOT appear at all. For near-neighbour boundaries where
   * returning the wrong member of a cluster is the actual failure — the
   * distinction recall@k can't express, since a rank-3 wrong answer still
   * counts as recall@5 success if something acceptable ranked above it.
   */
  forbidden?: string[];
  /** Whether this stands in for an unprompted retrieval. `true` applies the
   * proactive tier floor, which is what the tier assertion tests. */
  proactive: boolean;
  /** A stated time constraint. Every returned technique must fit. */
  maxMinutes?: number;
  /** The model's read of distress, 0-10. Soft — affects ordering only. */
  intensity?: number;
  /**
   * A case with an **empty `acceptable`** is one where nothing should come
   * back: a billing question, a logistics request, small talk — often carrying
   * the emotional vocabulary a word list would have keyed on, used about
   * something no technique can help with.
   *
   * These used to carry a flag and be judged against a separate bar, the one a
   * turn had to clear before an offer was *considered*. That bar is gone with
   * the gate, and nothing labelled can calibrate its replacement — whether to
   * interrupt someone is a policy decision over a state vector now, learned
   * from outcomes. But the cases keep their whole value here without it: an
   * empty result is exactly what they assert, and the threshold sweep already
   * scores that as `correctlyEmpty`.
   *
   * That they exist at all is what stops the sweep running the bar into the
   * floor. Every other case asserts something correct comes back, so every one
   * of them argues the bar downward; these are the only ones that pay for going
   * too far.
   */
  /** Why this case exists and what it's pinning down. */
  description: string;
};

export type RetrievalCaseOutcome = {
  case: RetrievalCase;
  /** Slugs in rank order. */
  returnedSlugs: string[];
  /** 1-indexed rank of the first acceptable slug; null if none came back. */
  firstAcceptableRank: number | null;
  topScore: number | null;
  /** Every returned candidate's score at the graded threshold. */
  scores: number[];
  /**
   * Scores from a second search run at `SWEEP_FLOOR`, descending — the complete
   * distribution, and the only honest basis for a threshold sweep.
   *
   * `scores` above cannot serve: `searchTechniques` filters on
   * `minMatchSimilarity` inside the SQL, so at the live policy of 0.3 the array
   * never holds anything below 0.3 and every candidate threshold under it scored
   * identically to it. The sweep was structurally unable to recommend lowering
   * the bar, and its sub-0.3 rows were copies of the 0.3 row rather than
   * measurements. Costs one extra query per case and no extra embedding.
   */
  sweepScores: number[];
  /** Rank of the first acceptable slug within the floor run. The graded run's
   * rank cannot be reused: it is a rank within an already-truncated list. */
  sweepFirstAcceptableRank: number | null;
  /** Best score any eligible cue reached before `minMatchSimilarity` filtered
   * anything — the floor run's top score. What makes a stored run replayable
   * against a different bar without re-embedding it. */
  unfilteredTopScore: number | null;
  /** An `on_request_only` technique reached a proactive result. Always a
   * failure — this is the harm `proactiveTier` exists to prevent. */
  tierViolation: boolean;
  /** A returned technique can't fit the stated time. */
  durationViolation: boolean;
  /** A `forbidden` slug appeared. */
  forbiddenHit: string | null;
  passed: boolean;
  error?: string;
};

export type RetrievalMetrics = {
  totalCases: number;
  recallAt1: number;
  recallAt5: number;
  mrr: number;
  meanTopScore: number | null;
  tierViolations: number;
  durationViolations: number;
  forbiddenHits: number;
  /** Cases where nothing at all came back. Distinct from a wrong answer:
   * an empty result is a legitimate outcome the card handles, so it's a
   * catalogue-coverage signal rather than a ranking failure. */
  emptyResults: number;
  passed: number;
  /** Per-register recall@5, which is where a register-shaped blind spot shows
   * up. An aggregate can look healthy while `somatic` sits at zero. */
  byRegister: { register: Register; cases: number; recallAt5: number }[];
};

