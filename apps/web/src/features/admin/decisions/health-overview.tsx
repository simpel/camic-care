"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/shadcn/components/ui/alert";
import { Switch } from "@repo/ui/shadcn/components/ui/switch";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { toast } from "sonner";

const LEARNING_TOAST = "admin-learning-toggle";

export function HealthOverview({
  availableTurns,
  exploreRate,
  conversionRate,
  learningEnabled,
}: {
  availableTurns: number;
  exploreRate: number | null;
  conversionRate: number | null;
  learningEnabled: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [enabled, setEnabled] = useState(learningEnabled);

  useEffect(() => {
    setEnabled(learningEnabled);
  }, [learningEnabled]);

  const handleToggle = (nextChecked: boolean) => {
    setEnabled(nextChecked);
    toast.loading(nextChecked ? "Enabling policy learning…" : "Disabling policy learning…", {
      id: LEARNING_TOAST,
    });

    startTransition(async () => {
      try {
        const res = await fetch("/api/admin/policy/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: nextChecked }),
        });

        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "Failed to update learning setting");
        }

        toast.success(
          nextChecked
            ? "Learning enabled. Candidate policies may now be promoted."
            : "Learning disabled. Policy locked.",
          { id: LEARNING_TOAST },
        );
        router.refresh();
      } catch (err) {
        setEnabled(!nextChecked);
        toast.error(
          err instanceof Error ? err.message : "Failed to update learning setting",
          { id: LEARNING_TOAST },
        );
      }
    });
  };

  const learningToggleAction = (
    <AlertAction className="top-1/2 -translate-y-1/2 right-3 flex items-center">
      <Switch
        checked={enabled}
        onCheckedChange={handleToggle}
        disabled={isPending}
        aria-label="Toggle policy learning"
      />
    </AlertAction>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* Activity */}
      {availableTurns > 0 ? (
        <Alert className="border-green-500/50 bg-green-500/10 text-green-900 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4 stroke-green-600 dark:stroke-green-500" />
          <AlertTitle>System Active</AlertTitle>
          <AlertDescription>
            Evaluating traffic.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>System Quiet</AlertTitle>
          <AlertDescription>
            No eligible turns.
          </AlertDescription>
        </Alert>
      )}

      {/* Learning */}
      {!enabled ? (
        <Alert className="border-yellow-500/50 bg-yellow-500/10 text-yellow-900 dark:text-yellow-400">
          <AlertTriangle className="h-4 w-4 stroke-yellow-600 dark:stroke-yellow-500" />
          <AlertTitle>Learning Disabled</AlertTitle>
          <AlertDescription>
            Policy locked.
          </AlertDescription>
          {learningToggleAction}
        </Alert>
      ) : exploreRate !== null && exploreRate < 0.02 ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Exploration Collapsed</AlertTitle>
          <AlertDescription>
            Learning halted.
          </AlertDescription>
          {learningToggleAction}
        </Alert>
      ) : (
        <Alert className="border-green-500/50 bg-green-500/10 text-green-900 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4 stroke-green-600 dark:stroke-green-500" />
          <AlertTitle>Policy Learning</AlertTitle>
          <AlertDescription>
            Exploring normally.
          </AlertDescription>
          {learningToggleAction}
        </Alert>
      )}

      {/* Effectiveness */}
      {conversionRate !== null ? (
        conversionRate > 0.1 ? (
          <Alert className="border-green-500/50 bg-green-500/10 text-green-900 dark:text-green-400">
            <CheckCircle2 className="h-4 w-4 stroke-green-600 dark:stroke-green-500" />
            <AlertTitle>Healthy Conversion</AlertTitle>
            <AlertDescription>
              {Math.round(conversionRate * 100)}% accepted.
            </AlertDescription>
          </Alert>
        ) : (
          <Alert className="border-yellow-500/50 bg-yellow-500/10 text-yellow-900 dark:text-yellow-400">
            <AlertTriangle className="h-4 w-4 stroke-yellow-600 dark:stroke-yellow-500" />
            <AlertTitle>Low Conversion</AlertTitle>
            <AlertDescription>
              Only {Math.round(conversionRate * 100)}% accepted.
            </AlertDescription>
          </Alert>
        )
      ) : (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Awaiting Conversions</AlertTitle>
          <AlertDescription>
            Insufficient data.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
