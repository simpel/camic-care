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

/** One entry, because one field is auto-tuned. Kept as a map rather than
 * inlined so the table renders a historic row for a retired field as its raw
 * column name instead of pretending it was this one. */
const FIELD_LABELS: Record<string, string> = {
  minMatchSimilarity: "Min match similarity",
};

/** What the page hands down — `RetrievalConfigAdjustment`'s columns, dates
 * pre-serialized to ISO strings since this renders from a server component
 * and doesn't need to be a client one. */
export type CalibrationAdjustmentRow = {
  id: string;
  runId: string | null;
  field: string;
  fromValue: number;
  toValue: number;
  recommendedValue: number;
  applied: boolean;
  reason: string;
  createdAt: string;
};

/**
 * Calibration history — every decision `/api/cron/retrieval-calibration` has
 * made, newest first.
 *
 * This replaced a panel that showed only the *last* run's two recommendations
 * behind "Apply" buttons — the right shape when a human still pressed the
 * button, wrong once the cron applies its own decisions nightly (Phase 5).
 * The audit posture matches `ModelRateAdjustment`: an existing table in this
 * repo that nothing in `apps/web` ever reads, kept as a warning rather than a
 * pattern. `RetrievalConfigAdjustment` exists so this page doesn't repeat
 * that mistake with the other self-tuning job.
 *
 * `recommendedValue` next to `toValue` is the point of the row, not
 * decoration — it's what the sweep asked for, before the guardrails
 * (`decide.ts`'s band and per-run step limit) clamped it. A gap between the
 * two is the guardrails visibly doing their job, so it's called out inline
 * rather than left for someone to notice the two numbers differ.
 */
export function CalibrationPanel({ adjustments }: { adjustments: CalibrationAdjustmentRow[] }) {
  if (adjustments.length === 0) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-dashed bg-card px-4 py-3">
        <span className="text-sm font-medium">No calibration runs recorded yet</span>
        <p className="text-xs text-muted-foreground">
          The nightly calibration cron writes a row here whether or not it changes anything —
          until the first run lands, the threshold above is an untested guess.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Field</TableHead>
            <TableHead>From → to</TableHead>
            <TableHead>Sweep recommended</TableHead>
            <TableHead>Outcome</TableHead>
            <TableHead>Reason</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {adjustments.map((row) => {
            // The guardrails visibly at work: what the sweep asked for versus
            // what actually landed (or would have) after the band clamp and
            // the per-run step limit.
            const clamped = row.recommendedValue !== row.toValue;
            return (
              <TableRow key={row.id}>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  {shortDate(row.createdAt)}
                  {row.runId ? (
                    <>
                      {" · "}
                      <Link
                        href={`/admin/evals/retrieval/${row.runId}`}
                        className="underline"
                      >
                        run
                      </Link>
                    </>
                  ) : null}
                </TableCell>
                <TableCell className="text-sm">{FIELD_LABELS[row.field] ?? row.field}</TableCell>
                <TableCell className="text-sm tabular-nums whitespace-nowrap">
                  {row.fromValue} → {row.toValue}
                </TableCell>
                <TableCell className="text-sm tabular-nums whitespace-nowrap">
                  {row.recommendedValue}
                  {clamped ? (
                    <span className="ml-1.5 text-xs text-muted-foreground">
                      (guardrails held it to {row.toValue})
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <Badge variant={row.applied ? "default" : "secondary"}>
                    {row.applied ? "applied" : "held back"}
                  </Badge>
                </TableCell>
                <TableCell className="max-w-sm text-xs text-muted-foreground">
                  {row.reason}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
