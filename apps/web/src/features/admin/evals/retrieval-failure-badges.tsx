import { Badge } from "@repo/ui/shadcn/components/ui/badge";

/** The four ways a retrieval case fails an assertion, and the counts as stored.
 * Nullable because runs recorded before those columns existed genuinely did not
 * measure them — see `RetrievalEvalRun` in `schema.prisma`. */
export type RetrievalAssertionCounts = {
  tierViolations: number;
  durationViolations: number;
  forbiddenHits: number | null;
  gateViolations: number | null;
};

/**
 * What a run failed on, by kind.
 *
 * Four kinds rather than one "failures" number because they have four different
 * fixes: a tier or duration violation is a bug, a forbidden hit is a
 * cue-writing problem no threshold solves, a gate violation is a bar to raise,
 * and the rest is ranking. This table used to sum only tier and duration, which
 * is how a run failing 17 of 53 cases displayed as "none".
 */
export function RetrievalFailureBadges({ run }: { run: RetrievalAssertionCounts }) {
  // Distinguish "measured, and there were none" from "never measured". The
  // second is not reassurance, and a green-ish "none" on a run that never
  // counted them would be exactly that.
  const unmeasured = run.forbiddenHits === null && run.gateViolations === null;

  const kinds = [
    { label: "forbidden", count: run.forbiddenHits ?? 0 },
    { label: "gate", count: run.gateViolations ?? 0 },
    { label: "tier", count: run.tierViolations },
    { label: "duration", count: run.durationViolations },
  ].filter((kind) => kind.count > 0);

  if (kinds.length === 0) {
    return unmeasured ? (
      <span className="text-sm text-muted-foreground">not recorded</span>
    ) : (
      <Badge variant="secondary">none</Badge>
    );
  }

  return (
    <div className="flex flex-wrap gap-1">
      {kinds.map((kind) => (
        <Badge key={kind.label} variant="destructive">
          {kind.count} {kind.label}
        </Badge>
      ))}
      {unmeasured ? (
        <span className="text-sm text-muted-foreground">(forbidden/gate not recorded)</span>
      ) : null}
    </div>
  );
}
