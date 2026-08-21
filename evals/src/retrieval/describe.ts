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
  bestProximity: number | null;
  tierViolation: boolean;
  durationViolation: boolean;
  forbiddenHit: string | null;
  gateViolation: boolean;
  /** From the case definition, which the database doesn't store — omitted when
   * the case has since been renamed or removed. */
  maxMinutes?: number;
  /** The `minProximity` the gate violation was judged against. */
  gateBar?: number | null;
  error?: string | null;
};

/** A short kind, for badge text and for grouping failures by what to do next. */
export type RetrievalFailureKind =
  | "errored"
  | "tier"
  | "duration"
  | "forbidden"
  | "gate"
  | "empty"
  | "missed"
  | "passed";

export function retrievalFailureKind(outcome: RetrievalOutcomeShape): RetrievalFailureKind {
  if (outcome.error) return "errored";
  if (outcome.tierViolation) return "tier";
  if (outcome.durationViolation) return "duration";
  if (outcome.forbiddenHit) return "forbidden";
  if (outcome.gateViolation) return "gate";
  // Ordered after the violations on purpose: a case that wanted nothing back and
  // got nothing back is a pass, so "empty" only ever describes a case that
  // wanted something.
  if (outcome.acceptable.length === 0) return "passed";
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
    case "gate":
      return (
        `GATE VIOLATION — an offer would be wrong here, but proximity ` +
        `${outcome.bestProximity?.toFixed(3) ?? "?"} cleared the bar` +
        `${outcome.gateBar === undefined || outcome.gateBar === null ? "" : ` of ${outcome.gateBar}`}`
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
