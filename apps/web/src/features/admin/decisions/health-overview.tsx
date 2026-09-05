import { Alert, AlertDescription, AlertTitle } from "@repo/ui/shadcn/components/ui/alert";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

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
      {!learningEnabled ? (
        <Alert className="border-yellow-500/50 bg-yellow-500/10 text-yellow-900 dark:text-yellow-400">
          <AlertTriangle className="h-4 w-4 stroke-yellow-600 dark:stroke-yellow-500" />
          <AlertTitle>Learning Disabled</AlertTitle>
          <AlertDescription>
            Policy locked.
          </AlertDescription>
        </Alert>
      ) : exploreRate !== null && exploreRate < 0.02 ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Exploration Collapsed</AlertTitle>
          <AlertDescription>
            Learning halted.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert className="border-green-500/50 bg-green-500/10 text-green-900 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4 stroke-green-600 dark:stroke-green-500" />
          <AlertTitle>Policy Learning</AlertTitle>
          <AlertDescription>
            Exploring normally.
          </AlertDescription>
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
