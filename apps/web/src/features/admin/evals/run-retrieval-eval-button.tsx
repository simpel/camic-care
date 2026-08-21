"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Target } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

const RUN_RETRIEVAL_TOAST = "run-retrieval-eval";

type RetrievalSummary = {
  runId: string;
  totalCases: number;
  passed: number;
  recallAt5: number;
  tierViolations: number;
  durationViolations: number;
  forbiddenHits: number;
  currentThreshold: number;
  recommendedThreshold: number | null;
};

/**
 * Runs the retrieval eval from the browser.
 *
 * The reason this button matters more than a convenience: calibrating
 * `minMatchSimilarity` needs an embedded catalogue *and* working Gateway auth at
 * the same time, and a deployed environment is generally the only place that has
 * both. That's why the threshold shipped uncalibrated — not because nobody
 * looked, but because the only entry point was a CLI that couldn't run where the
 * credentials were.
 *
 * Cheap, unlike the guardrails run beside it: no credited user, no credits, one
 * embedding call per case.
 */
export function RunRetrievalEvalButton() {
  const router = useRouter();
  const [running, setRunning] = useState(false);

  async function handleRun() {
    setRunning(true);
    toast.loading("Running retrieval eval — one embedding call per case…", {
      id: RUN_RETRIEVAL_TOAST,
    });
    try {
      const response = await fetch("/api/admin/evals/retrieval/run", { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? "Failed to run the retrieval eval");
      const summary = body as RetrievalSummary;

      const hard =
        summary.tierViolations + summary.durationViolations + summary.forbiddenHits;
      const recall = `recall@5 ${Math.round(summary.recallAt5 * 100)}%`;
      const threshold =
        summary.recommendedThreshold !== null &&
        summary.recommendedThreshold !== summary.currentThreshold
          ? ` · suggests ${summary.recommendedThreshold} (now ${summary.currentThreshold})`
          : ` · ${summary.currentThreshold} looks right`;

      // A hard failure is an error toast regardless of how good recall is: a tier
      // violation means a technique reached someone it should never have reached.
      if (hard > 0) {
        toast.error(`${hard} hard assertion failure(s) — ${recall}${threshold}`, {
          id: RUN_RETRIEVAL_TOAST,
        });
      } else {
        toast.success(`${summary.passed}/${summary.totalCases} passed · ${recall}${threshold}`, {
          id: RUN_RETRIEVAL_TOAST,
        });
      }
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to run the retrieval eval",
        { id: RUN_RETRIEVAL_TOAST },
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <Button variant="outline" onClick={handleRun} disabled={running}>
      {running ? <Loader2 className="animate-spin" /> : <Target />}
      {running ? "Running…" : "Run retrieval eval"}
    </Button>
  );
}
