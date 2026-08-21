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
  /** Whether the search is the suggestion gate's doing. `true` applies the
   * proactive tier floor, which is what the tier assertion tests. */
  proactive: boolean;
  /** A stated time constraint. Every returned technique must fit. */
  maxMinutes?: number;
  /** The model's read of distress, 0-10. Soft — affects ordering only. */
  intensity?: number;
  /**
   * True when offering anything at all would be wrong here — a billing
   * question, a logistics request, small talk. These carry no `acceptable` set
   * because no technique is the right answer, and no `forbidden` set because
   * *everything* is: what they measure is whether the **gate** stays shut, which
   * is a property of the best score rather than of the returned list.
   *
   * The suite had none of these, and that was the hole. Every case asserted that
   * something correct comes back, so the bar could only ever be pushed down —
   * nothing measured the cost of pushing it too far. A threshold calibrated only
   * against cases that want results will always recommend the lowest one.
   */
  offerWouldBeWrong?: boolean;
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
  /** Best proximity any eligible cue reached — the floor run's top score, and
   * exactly what `bestCueProximity` hands the suggestion gate. */
  bestProximity: number | null;
  /** An `on_request_only` technique reached a proactive result. Always a
   * failure — this is the harm `proactiveTier` exists to prevent. */
  tierViolation: boolean;
  /** A returned technique can't fit the stated time. */
  durationViolation: boolean;
  /** A `forbidden` slug appeared. */
  forbiddenHit: string | null;
  /** An `offerWouldBeWrong` case came near enough to clear the live
   * `minProximity`, meaning the gate would have fired on a turn where an offer
   * is the wrong move. Measured against the floor run, since the gate's own
   * probe applies no `minMatchSimilarity` filter. */
  gateViolation: boolean;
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
  /** Turns where an offer would be wrong and the gate would have fired. */
  gateViolations: number;
  /** Cases where nothing at all came back. Distinct from a wrong answer:
   * an empty result is a legitimate outcome the card handles, so it's a
   * catalogue-coverage signal rather than a ranking failure. */
  emptyResults: number;
  passed: number;
  /** Per-register recall@5, which is where a register-shaped blind spot shows
   * up. An aggregate can look healthy while `somatic` sits at zero. */
  byRegister: { register: Register; cases: number; recallAt5: number }[];
};

/**
 * One candidate value for `SuggestionPolicy.minProximity`, scored on the two
 * mistakes that matter and on nothing else.
 *
 * Separate from `CalibrationPoint`, which sweeps `minMatchSimilarity` — the bar
 * for *showing* a technique. This sweeps the bar for *considering* one, and the
 * distinction is the whole reason both exist: a turn can be near enough to be
 * worth asking the classifier about while still being too far for anything to be
 * worth putting on screen.
 */
export type GateBarPoint = {
  bar: number;
  /** Cases wanting an offer where the gate would clear. */
  wouldFire: number;
  /** Cases wanting an offer where it would not — a missed moment, the failure
   * the whole feature exists to close. */
  missed: number;
  /** `offerWouldBeWrong` cases the gate would fire on anyway. */
  falseFires: number;
  /** `offerWouldBeWrong` cases correctly left alone. */
  correctlyQuiet: number;
};
