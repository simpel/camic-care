import Link from "next/link";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { shortDate } from "@repo/ui/chat-cards";

/** One nightly attempt, as the page hands it down. Dates pre-serialized so
 * this stays a server component — nothing here is interactive; the two things
 * that act live on `/admin/operations` behind a confirmation. */
export type TrainingRunRow = {
  id: string;
  startedAt: string;
  rowsConsidered: number;
  rowsUsed: number;
  rowsSkipped: number;
  clusters: number;
  candidateEstimate: number | null;
  activeEstimate: number | null;
  differenceEstimate: number | null;
  differenceStdErr: number | null;
  marginStdErrs: number | null;
  learningEnabled: boolean;
  promoted: boolean;
  blockingReason: string | null;
};

export type PolicyVersionRow = {
  id: string;
  kind: string;
  status: string;
  featureSpecVersion: number;
  rewardVersion: number;
  trainedRows: number;
  opeEstimate: number | null;
  opeStdErr: number | null;
  activatedAt: string | null;
  createdAt: string;
  notes: string;
};

/** A value on the reward scale: signed, three places. Not a percentage — it is
 * an arbitrary scale, and the only meaningful thing about a value is how it
 * compares to the other policy's. */
function value(reward: number | null): string {
  if (reward === null) return "—";
  return `${reward >= 0 ? "+" : ""}${reward.toFixed(3)}`;
}

/** The margin, in standard errors. The number the promotion rule actually
 * compares against `promotionMarginStdErrs`, so it is shown as itself rather
 * than as a derived interval — the point is that it is a hurdle height, not a
 * significance test. */
function margin(stdErrs: number | null): string {
  if (stdErrs === null) return "—";
  return `${stdErrs >= 0 ? "+" : ""}${stdErrs.toFixed(2)}σ`;
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  active: "default",
  shadow: "secondary",
  retired: "outline",
  reverted: "destructive",
};

/**
 * Training history, and the versions it produced.
 *
 * Two tables rather than one, because they answer different questions. The runs
 * say **why the policy has or has not moved** — which is the thing an absence
 * cannot tell you, and the reason a run is recorded when it promotes nothing.
 * The versions say **what is in service and what could be put there**.
 *
 * `Margin` is the column to read. A run that promoted nothing because the
 * candidate was inside the error bar is the system working; a run that promoted
 * nothing while clearing the margin means `learningEnabled` is off, and that
 * distinction is what tells an operator whether there is a decision waiting for
 * them.
 */
export function TrainingPanel({
  runs,
  versions,
}: {
  runs: TrainingRunRow[];
  versions: PolicyVersionRow[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Training runs</h3>
        {runs.length === 0 ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-dashed bg-card px-4 py-3">
            <span className="text-sm font-medium">No training runs yet</span>
            <p className="text-xs text-muted-foreground">
              The nightly job writes a row here whether or not it promotes anything, so once it has
              run this is where the reason a policy has not moved lives. Until then, the policy in
              service is the hand-specified prior.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Rows</TableHead>
                  <TableHead>People</TableHead>
                  <TableHead>Candidate</TableHead>
                  <TableHead>In service</TableHead>
                  <TableHead>Margin</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {shortDate(run.startedAt)}
                    </TableCell>
                    <TableCell className="text-sm tabular-nums whitespace-nowrap">
                      {run.rowsUsed}
                      {/* Skipped rows are counted rather than dropped silently:
                          most of the reasons a row is skipped are bugs, so a
                          number here is a signal and not a cost. */}
                      {run.rowsSkipped > 0 ? (
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          ({run.rowsSkipped} skipped)
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">{run.clusters}</TableCell>
                    <TableCell className="text-sm tabular-nums whitespace-nowrap">
                      {value(run.candidateEstimate)}
                    </TableCell>
                    <TableCell className="text-sm tabular-nums whitespace-nowrap">
                      {value(run.activeEstimate)}
                    </TableCell>
                    <TableCell className="text-sm tabular-nums whitespace-nowrap">
                      {margin(run.marginStdErrs)}
                    </TableCell>
                    <TableCell>
                      {run.promoted ? (
                        <Badge>promoted</Badge>
                      ) : (
                        <Badge variant="secondary">held back</Badge>
                      )}
                      {!run.promoted && !run.learningEnabled ? (
                        <span className="ml-1.5 text-xs text-muted-foreground">learning off</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-md text-xs text-muted-foreground">
                      {run.blockingReason ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Policy versions</h3>
        <p className="text-xs text-muted-foreground">
          Retired rather than deleted, so every decision&rsquo;s{" "}
          <code className="text-[11px]">policyVersionId</code> stays resolvable and a rollback is
          one write. Promote or revert from{" "}
          <Link href="/admin/operations" className="underline">
            /admin/operations
          </Link>
          .
        </p>
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Created</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Spec</TableHead>
                <TableHead>Fitted on</TableHead>
                <TableHead>Estimated value</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versions.map((version) => (
                <TableRow key={version.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {shortDate(version.createdAt)}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {version.kind.replace("_", " ")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[version.status] ?? "outline"}>
                      {version.status}
                    </Badge>
                  </TableCell>
                  {/* Both versions, because a policy is only ever valid against
                      the pair it was fitted under — a mismatch is why a
                      promotion gets refused, and this is where that is
                      visible. */}
                  <TableCell className="text-xs tabular-nums whitespace-nowrap text-muted-foreground">
                    f{version.featureSpecVersion} / r{version.rewardVersion}
                  </TableCell>
                  <TableCell className="text-sm tabular-nums">
                    {version.trainedRows > 0 ? version.trainedRows : "—"}
                  </TableCell>
                  <TableCell className="text-sm tabular-nums whitespace-nowrap">
                    {version.opeEstimate === null ? (
                      // Null on the hand-specified prior, and correctly so:
                      // there was nothing it was estimated against.
                      <span className="text-muted-foreground">not estimated</span>
                    ) : (
                      <>
                        {value(version.opeEstimate)}
                        {version.opeStdErr !== null ? (
                          <span className="ml-1 text-xs text-muted-foreground">
                            ± {version.opeStdErr.toFixed(3)}
                          </span>
                        ) : null}
                      </>
                    )}
                  </TableCell>
                  <TableCell className="max-w-md text-xs text-muted-foreground">
                    {version.notes}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
