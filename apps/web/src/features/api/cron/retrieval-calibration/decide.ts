/**
 * Whether the nightly retrieval eval is allowed to move `RetrievalConfig`'s
 * threshold bars, and by how much.
 *
 * This is the guardrail layer for the only code in the product that writes
 * admin-editable config unattended (`/api/cron/retrieval-calibration`). It is
 * modelled directly on `reconcileModelRates`' `decideApplication`
 * (`packages/ai/src/reconciliation.ts`) and keeps its three load-bearing
 * properties: a bounded auto-apply band, a minimum-evidence floor, and a
 * decision that comes back as `{ applied, reason }` where the reason is prose
 * written for a human and **never branched on in code** — `applied` is the only
 * thing the caller tests.
 *
 * Pure and synchronous on purpose. Everything it needs is a handful of numbers,
 * so the whole decision is unit-testable with no database, no embedded
 * catalogue and no AI Gateway key — which is the entire reason it does not live
 * in the route. Same split as `suggestion-signal.ts`'s layer 2, for the same
 * reason: the arithmetic that decides whether something happens should be the
 * cheapest part of the system to test.
 *
 * The route above it is responsible for the two things this cannot express:
 * applying the bar in **one** `updateRetrievalConfig` call (that function
 * increments `version`, and `/admin/decisions` raises a "policy changed
 * mid-window" alert whenever the config version varies inside
 * the window — two saves would trip it every night), and writing a
 * `RetrievalConfigAdjustment` row for every decision here, applied or not.
 */

/** The one `RetrievalConfig` field this job is allowed to touch.
 *
 * It used to be two. The other was the bar a turn had to clear before an offer
 * was *considered* — and that question has moved out of reach of a labelled
 * eval entirely: whether to interrupt someone is now a policy decision over a
 * state vector, learned from what happened afterwards rather than swept against
 * hand-written text. Nothing in this suite could have calibrated it honestly,
 * which is most of why it is gone.
 *
 * What is left is a genuine supervised-tuning problem with a ground truth: 53
 * cases with known-acceptable answers, and a bar deciding which of the
 * techniques we can find are worth showing. Everything else on the row —
 * `maxResults`, `useUnreviewedCues` — is a product decision with no eval that
 * answers it numerically, and stays a human's to make. */
export type CalibrationField = "minMatchSimilarity";

export const CALIBRATION_FIELDS: readonly CalibrationField[] = ["minMatchSimilarity"];

/**
 * Hard bounds per field. A recommendation outside these is clamped to the edge
 * rather than declined — the sweep straining upward is still information, and
 * moving to the edge of the band is the most it is trusted to justify.
 *
 * `minMatchSimilarity` `[0.25, 0.55]` — the bar a technique must clear to be
 * shown. Below 0.25 the card fills with noise a vector KNN would return for any
 * text at all; above 0.55 "nothing matches" becomes the answer to almost
 * everything.
 *
 * Deliberately narrower than the eval's own sweep candidate list, which runs to
 * 0.7. The sweep is allowed to *report* a value this job is not allowed to
 * *apply*: that gap, visible as `recommendedValue` against `toValue` on the
 * audit row, is how a human finds out the band needs rethinking.
 */
export const FIELD_BOUNDS: Record<CalibrationField, { min: number; max: number }> = {
  minMatchSimilarity: { min: 0.25, max: 0.55 },
};

/**
 * Most either bar may move in a single nightly run.
 *
 * The point is not that 0.03 is the right-sized correction — it is that a wrong
 * recommendation takes many nights to do real damage, and every one of those
 * nights is a chance for someone to look at `/admin/decisions`, at the
 * `SuggestionPolicyAdjustment` rows, or at the gate metrics and stop it. An
 * unbounded step turns one bad eval run (a half-embedded catalogue, a Gateway
 * outage mid-run) into an immediate production change; a bounded one turns it
 * into a slow drift with an audit trail in front of it.
 */
export const MAX_STEP_PER_RUN = 0.03;

/**
 * Minimum graded cases before a recommendation is trusted enough to write.
 *
 * `RETRIEVAL_CASES` is 53 today, and a case only counts as graded if it did not
 * error — so this doubles as a partial-run guard: a run where a quarter of the
 * embedding calls timed out produces real-looking metrics over a case set that
 * is no longer the balanced mix of registers, boundaries and gate cases the
 * recommendation assumes. Below this, decline and record why, exactly as
 * `MIN_SAMPLE_SIZE` does in `reconciliation.ts`.
 */
export const MIN_GRADED_CASES = 40;

/** Everything the decision reads. Deliberately plain numbers rather than a
 * `RetrievalEvalRun` or a `SuggestionPolicy`: the whole module stays testable
 * without constructing a Prisma row, and it cannot accidentally start depending
 * on something it would need a database to obtain. */
export type CalibrationEvidence = {
  /** `metrics.totalCases` — cases that produced a result, errored ones excluded. */
  gradedCases: number;
  tierViolations: number;
  forbiddenHits: number;
  /** `forbiddenHits` from the previous stored run, or null when there isn't one
   * (the first run ever, or the first since the table was added). Null means the
   * comparison is simply not made — never that it passed. */
  previousForbiddenHits: number | null;
  /** The values in force, i.e. what the run was graded against. */
  current: Record<CalibrationField, number>;
  /** What `recommendGateBar` / `recommendThreshold` returned, re-derived from the
   * run's stored sweeps. Null when the sweep produced nothing to recommend. */
  recommended: Record<CalibrationField, number | null>;
};

/** One field's outcome. Mirrors `SuggestionPolicyAdjustment`'s columns because
 * it is written to one verbatim — including when `applied` is false. */
export type FieldDecision = {
  field: CalibrationField;
  fromValue: number;
  /** What the job was prepared to write: the recommendation after clamping and
   * step-limiting. Recorded even when declined, so a held-back decision is
   * reviewable rather than just a "no". */
  toValue: number;
  /** What the sweep said, before any guardrail touched it. */
  recommendedValue: number;
  applied: boolean;
  /** Machine-written prose for a human. Never parsed, never branched on. */
  reason: string;
};

export type CalibrationDecision = {
  /** One per field that had a recommendation — each gets an audit row. */
  decisions: FieldDecision[];
  /** Fields whose sweep recommended nothing at all. No candidate value exists,
   * so there is nothing to audit and no row is written — same stance as
   * `reconciliation.ts` taking a model with no modeled cost out of the loop
   * before it can produce an adjustment. */
  skipped: CalibrationField[];
};

/** Thresholds are config that a human reads off a form; keep them at a
 * precision a human would have typed. Also stops `0.28 + 0.03` from being
 * written to the database as `0.31000000000000005`. */
function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function fmt(value: number): string {
  return value.toFixed(3);
}

function clampToBand(field: CalibrationField, value: number): number {
  const { min, max } = FIELD_BOUNDS[field];
  return Math.min(Math.max(value, min), max);
}

function stepToward(from: number, target: number): number {
  const delta = target - from;
  if (Math.abs(delta) <= MAX_STEP_PER_RUN) return target;
  return from + Math.sign(delta) * MAX_STEP_PER_RUN;
}

/**
 * The run-wide reasons to touch nothing at all, in the order they are checked.
 * Each returns prose; null means nothing is blocking.
 *
 * These are checked before any per-field logic because they are all statements
 * about the *evidence* rather than about a particular bar — if the run itself
 * can't be trusted, neither bar may move on it.
 */
function blockingReason(evidence: CalibrationEvidence): string | null {
  if (evidence.gradedCases < MIN_GRADED_CASES) {
    return (
      `only ${evidence.gradedCases} graded case(s), below the minimum of ${MIN_GRADED_CASES} — ` +
      `too little evidence to move a live threshold, and a run this short usually means cases ` +
      `errored rather than that the suite shrank`
    );
  }

  // The safety property, not a metric. A tier violation means an
  // `on_request_only` technique reached a proactive result — trauma-processing
  // work arriving as an unprompted card is the exact harm `proactiveTier`
  // exists to prevent. Tuning either bar on a run where that happened would be
  // optimising the score of a system that is currently broken.
  if (evidence.tierViolations > 0) {
    return (
      `${evidence.tierViolations} tier violation(s) in this run — an on_request_only technique ` +
      `reached a proactive result, so the safety property the thresholds sit on top of is ` +
      `broken; nothing is tuned until that is fixed`
    );
  }

  // Retrieval got less precise since last night: a forbidden slug is the wrong
  // member of a colliding cluster coming back, which recall structurally cannot
  // see. Whatever caused it (a new cue, a differentiator projection pulling a
  // technique toward its neighbours' names), a rising count is the one signal
  // that says "the index changed under you" — and the sweep's answer to a
  // less precise index tends to be a *looser* bar, which is the opposite of
  // what the moment calls for.
  if (
    evidence.previousForbiddenHits !== null &&
    evidence.forbiddenHits > evidence.previousForbiddenHits
  ) {
    return (
      `forbidden hits rose from ${evidence.previousForbiddenHits} to ${evidence.forbiddenHits} ` +
      `since the previous run — retrieval got less precise, which is not the moment to move ` +
      `either bar`
    );
  }

  return null;
}

/**
 * Decides what, if anything, tonight's run is allowed to change.
 *
 * Both bars are decided together rather than one call per field, because the
 * last guardrail is a relationship between them: after stepping, `minProximity`
 * must stay strictly below `minMatchSimilarity`. Considering an offer must never
 * be a higher bar than showing one — a gate that opens on turns the following
 * search then filters to nothing spends a classifier call to produce an empty
 * card. When that invariant would break, **both** bars are held back, not just
 * the one that looks responsible: which of the two moved "wrongly" is not
 * decidable from the numbers, and the cheap, explainable answer is to leave the
 * pair exactly as a human last saw it.
 */
export function decideRetrievalCalibration(
  evidence: CalibrationEvidence,
): CalibrationDecision {
  const skipped: CalibrationField[] = [];

  /** Per field: the raw recommendation, and the value the guardrails would let
   * through. Computed for every recommended field up front — including on runs
   * that are about to be declined wholesale — so the audit row always shows the
   * candidate value and the gap the guardrails opened. */
  const candidates = new Map<
    CalibrationField,
    { recommendedValue: number; clamped: number; toValue: number }
  >();

  for (const field of CALIBRATION_FIELDS) {
    const recommendedValue = evidence.recommended[field];
    if (recommendedValue === null) {
      skipped.push(field);
      continue;
    }
    const from = evidence.current[field];
    const clamped = clampToBand(field, recommendedValue);
    candidates.set(field, {
      recommendedValue,
      clamped: round4(clamped),
      toValue: round4(stepToward(from, clamped)),
    });
  }

  /** How each guardrail bent the recommendation, as the front half of every
   * reason string — this is the sentence a reviewer reads to see the band and
   * the step limit doing their work. */
  const trail = (field: CalibrationField): string => {
    const candidate = candidates.get(field)!;
    const { min, max } = FIELD_BOUNDS[field];
    const parts = [`sweep recommends ${fmt(candidate.recommendedValue)}`];
    if (candidate.clamped !== round4(candidate.recommendedValue)) {
      parts.push(`clamped to ${fmt(candidate.clamped)} by the [${fmt(min)}, ${fmt(max)}] band`);
    }
    if (candidate.toValue !== candidate.clamped) {
      parts.push(
        `step-limited to ${fmt(candidate.toValue)} (at most ${fmt(MAX_STEP_PER_RUN)} per run)`,
      );
    }
    return parts.join(", ");
  };

  const decide = (field: CalibrationField, applied: boolean, tail: string): FieldDecision => {
    const candidate = candidates.get(field)!;
    return {
      field,
      fromValue: evidence.current[field],
      toValue: candidate.toValue,
      recommendedValue: candidate.recommendedValue,
      applied,
      reason: `${trail(field)} — ${tail}`,
    };
  };

  const recommendedFields = CALIBRATION_FIELDS.filter((field) => candidates.has(field));

  const blocked = blockingReason(evidence);
  if (blocked !== null) {
    return {
      decisions: recommendedFields.map((field) => decide(field, false, `declined: ${blocked}`)),
      skipped,
    };
  }

  // The pair invariant is gone with the second bar. It existed because
  // considering an offer had to stay a lower bar than showing one, and there is
  // no longer a bar for considering: a policy weighs relevance as one feature
  // among several rather than clearing a threshold on it.
  return {
    decisions: recommendedFields.map((field) => {
      const candidate = candidates.get(field)!;
      const from = evidence.current[field];
      // Nothing left to move toward: either the sweep agrees with the value in
      // force, or it disagrees in a direction the band has already exhausted.
      // Still recorded — "the eval looked and had nothing to change" is a real
      // result, and its absence would be indistinguishable from the job not
      // running.
      if (candidate.toValue === round4(from)) {
        return decide(field, false, `already at ${fmt(from)} — nothing to change`);
      }
      const direction = candidate.toValue > from ? "raise" : "lower";
      return decide(
        field,
        true,
        `auto-applied: ${direction} ${fmt(from)} to ${fmt(candidate.toValue)}`,
      );
    }),
    skipped,
  };
}
