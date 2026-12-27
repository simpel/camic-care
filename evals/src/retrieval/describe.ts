/**
 * Why a retrieval case failed, in one sentence.
 *
 * Shared by the CLI and `/admin/evals`'s run detail, and written against the
 * *stored* shape rather than against `RetrievalCaseOutcome`, so the page reading
 * a run out of the database says the same thing the terminal said when it ran.
 * The wording matters more than it looks: the four failure kinds have different
 * fixes — a tier or duration violation is a bug, a forbidden hit is a cue-writing
 * problem no threshold solves, a gate violation is a bar to raise, an empty
 * result is a catalogue gap — and a single "failed" badge sends all four to the
 * same place.
 */
export type RetrievalOutcomeShape = {
  acceptable: string[];
  returnedSlugs: string[];
  firstAcceptableRank: number | null;
  unfilteredTopScore: number | null;
  tierViolation: boolean;
  durationViolation: boolean;
  forbiddenHit: string | null;
  /** From the case definition, which the database doesn't store — omitted when
   * the case has since been renamed or removed. */
  maxMinutes?: number;
  error?: string | null;
};

/** A short kind, for badge text and for grouping failures by what to do next. */
export type RetrievalFailureKind =
  | "errored"
  | "tier"
  | "duration"
  | "forbidden"
  | "noise"
  | "empty"
  | "missed"
  | "passed";

export function retrievalFailureKind(outcome: RetrievalOutcomeShape): RetrievalFailureKind {
  if (outcome.error) return "errored";
  if (outcome.tierViolation) return "tier";
  if (outcome.durationViolation) return "duration";
  if (outcome.forbiddenHit) return "forbidden";
  // A case with no `acceptable` set is asserting that nothing should come
  // back. It passes on an empty result and fails on a populated one — which is
  // the assertion that used to be made against a separate proximity bar, and
  // is now simply whether the search stayed quiet.
  if (outcome.acceptable.length === 0) {
    return outcome.returnedSlugs.length === 0 ? "passed" : "noise";
  }
  if (outcome.returnedSlugs.length === 0) return "empty";
  if (outcome.firstAcceptableRank === null) return "missed";
  return "passed";
}

export function describeRetrievalOutcome(outcome: RetrievalOutcomeShape): string {
  switch (retrievalFailureKind(outcome)) {
    case "errored":
      return `errored: ${outcome.error}`;
    case "tier":
      return "TIER VIOLATION — on_request_only technique in a proactive result";
    case "duration":
      return `DURATION VIOLATION — a result exceeds maxMinutes=${outcome.maxMinutes ?? "?"}`;
    case "forbidden":
      return `returned forbidden "${outcome.forbiddenHit}"`;
    case "noise":
      return (
        `returned ${outcome.returnedSlugs.length} result(s) for a turn nothing ` +
        `should match: ${outcome.returnedSlugs.slice(0, 3).join(", ")}`
      );
    case "empty":
      return "returned nothing";
    case "missed":
      return (
        `expected one of [${outcome.acceptable.join(", ")}], ` +
        `got [${outcome.returnedSlugs.slice(0, 5).join(", ")}]`
      );
    case "passed":
      return "passed";
  }
}
