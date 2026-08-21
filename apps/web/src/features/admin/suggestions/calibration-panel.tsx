"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { savePolicyPatch } from "./save-policy";
import type { PolicyPatch } from "./schema";

/** Everything the panel needs about the most recent retrieval run, resolved
 * server-side. The recommendations are re-derived from that run's stored sweeps
 * on the page, so this component never imports the eval package. */
export type LastRetrievalRun = {
  id: string;
  startedAt: string;
  totalCases: number;
  /** Null on runs recorded before the pass count was stored. */
  passedCases: number | null;
  recallAt5: number;
  recommendedGateBar: number | null;
  recommendedMatchBar: number | null;
};

type Bar = {
  field: "minProximity" | "minMatchSimilarity";
  label: string;
  what: string;
  current: number;
  recommended: number | null;
};

/**
 * The retrieval eval's recommendation, next to the two numbers it recommends.
 *
 * The measurement and the dial were on different pages: the eval ran from
 * `/admin/operations`, printed "gate bar suggests 0.3 (now 0.28)" into a toast,
 * and then that was the only record of it — the number had to be carried by hand
 * to this page and typed in from memory. The toast is also the wrong place for
 * it: it's the one part of the run that is still true tomorrow.
 *
 * Applying is one click but it is not automatic, and shouldn't be. A
 * recommendation is what 53 synthetic cases say; whether to take it is a
 * judgement about real conversations, and the run detail is linked here so that
 * judgement can be made against the sweep rather than against a single number.
 */
export function CalibrationPanel({
  policy,
  run,
}: {
  policy: { minProximity: number; minMatchSimilarity: number };
  run: LastRetrievalRun | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);

  if (!run) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-dashed bg-card px-4 py-3">
        <span className="text-sm font-medium">No retrieval run recorded yet</span>
        <p className="text-xs text-muted-foreground">
          Until one exists, both bars below are considered guesses rather than measured values. The
          run costs no credits — one embedding call per case — and lives on{" "}
          <Link href="/admin/operations" className="underline">
            /admin/operations
          </Link>
          .
        </p>
      </div>
    );
  }

  const bars: Bar[] = [
    {
      field: "minProximity",
      label: "Gate bar",
      what: "how near a turn must come before an offer is considered",
      current: policy.minProximity,
      recommended: run.recommendedGateBar,
    },
    {
      field: "minMatchSimilarity",
      label: "Match bar",
      what: "the score a technique must reach to be shown",
      current: policy.minMatchSimilarity,
      recommended: run.recommendedMatchBar,
    },
  ];

  async function apply(bar: Bar) {
    if (bar.recommended === null) return;
    setPending(bar.field);
    try {
      await savePolicyPatch({ [bar.field]: bar.recommended } as PolicyPatch, bar.label);
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border bg-card px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium">What the last retrieval run recommends</span>
        <Link
          href={`/admin/evals/retrieval/${run.id}`}
          className="text-xs text-muted-foreground underline"
        >
          {run.startedAt.slice(0, 16).replace("T", " ")} ·{" "}
          {run.passedCases === null ? null : `${run.passedCases}/${run.totalCases} passed · `}
          recall@5 {Math.round(run.recallAt5 * 100)}% · see the sweep
        </Link>
      </div>

      <div className="flex flex-col gap-3">
        {bars.map((bar) => {
          const agrees = bar.recommended !== null && bar.recommended === bar.current;
          return (
            <div
              key={bar.field}
              className="flex flex-col gap-2 border-t pt-3 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-sm">
                  {bar.label}{" "}
                  <span className="tabular-nums text-muted-foreground">now {bar.current}</span>
                </span>
                <span className="text-xs text-muted-foreground">{bar.what}</span>
              </div>

              {bar.recommended === null ? (
                <span className="text-xs text-muted-foreground">no recommendation recorded</span>
              ) : agrees ? (
                // Not a button. Agreement is the outcome worth reading as
                // "nothing to do here", and a disabled Apply reads as broken.
                <Badge variant="secondary" className="w-fit">
                  {bar.recommended} looks right
                </Badge>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending !== null}
                  onClick={() => void apply(bar)}
                  className="w-fit"
                >
                  {pending === bar.field ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : null}
                  Apply {bar.recommended}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        A recommendation is what 53 synthetic cases say, not a verdict on real conversations —
        the gate bar is chosen as the highest that misses nothing, the match bar by weighting a
        wrongly-empty result double. Read the sweep before taking either.
      </p>
    </div>
  );
}
