import { Badge } from "@repo/ui/shadcn/components/ui/badge";

/**
 * The proximity proxy's standing verdict.
 *
 * The reward has five terms that are measurements and one that is a proxy, and
 * the proxy shipped with a stated kill condition: correlate it against measured
 * relief on the decisions carrying both, and remove the term if the correlation
 * is null. This card is what makes that condition something the system performs
 * rather than something a person remembers — the nightly training run computes
 * it and stamps the result on the run, and this reads the newest one back.
 *
 * Read-only, like the rest of this page. Acting on a `kill` verdict is a
 * `REWARD_WEIGHTS` version bump and a deploy: rows already scored under the
 * current version have to keep meaning what they meant to the policy trained on
 * them, so an automatic response would either silently change what a stored
 * reward means or silently invalidate every model fitted on one.
 */

/** The stored verdict, as the page hands it down. */
export type ProxyValidationRow = {
  n: number;
  pearson: number | null;
  ci95: { low: number; high: number } | null;
  verdict: "insufficient" | "keep" | "kill";
  reason: string;
  /** When the run that computed it started. */
  computedAt: string;
};

/**
 * Reads the verdict out of a training run's stored diagnostics.
 *
 * Defensive because it is reading JSON written by whichever build ran that
 * night: a run from before this existed simply has no such key, and rendering
 * "not computed" for those is correct rather than a degradation.
 */
export function readProxyValidation(
  diagnostics: unknown,
  computedAt: string,
): ProxyValidationRow | null {
  if (typeof diagnostics !== "object" || diagnostics === null) return null;
  const raw = (diagnostics as { proxyValidation?: unknown }).proxyValidation;
  if (typeof raw !== "object" || raw === null) return null;
  const { n, pearson, ci95, verdict, reason } = raw as Record<string, unknown>;
  if (typeof n !== "number") return null;
  if (verdict !== "insufficient" && verdict !== "keep" && verdict !== "kill") return null;
  if (typeof reason !== "string") return null;

  const interval =
    typeof ci95 === "object" &&
    ci95 !== null &&
    typeof (ci95 as { low?: unknown }).low === "number" &&
    typeof (ci95 as { high?: unknown }).high === "number"
      ? { low: (ci95 as { low: number }).low, high: (ci95 as { high: number }).high }
      : null;

  return {
    n,
    pearson: typeof pearson === "number" ? pearson : null,
    ci95: interval,
    verdict,
    reason,
    computedAt,
  };
}

const VERDICT_LABEL: Record<ProxyValidationRow["verdict"], string> = {
  insufficient: "Not enough pairs yet",
  keep: "Tracks relief",
  kill: "Remove the term",
};

/** `destructive` only on `kill`. A verdict of `insufficient` is the expected
 * state for months and styling it as a warning would train people to ignore the
 * one that matters. */
const VERDICT_VARIANT: Record<ProxyValidationRow["verdict"], "secondary" | "default" | "destructive"> =
  {
    insufficient: "secondary",
    keep: "default",
    kill: "destructive",
  };

function signed(value: number): string {
  return `${value >= 0 ? "" : "−"}${Math.abs(value).toFixed(3)}`;
}

export function ProxyPanel({ validation }: { validation: ProxyValidationRow | null }) {
  if (!validation) {
    return (
      <p className="text-sm text-muted-foreground">
        No training run has recorded a proxy validation yet. It is computed on every run, so this
        fills in after the next one.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={VERDICT_VARIANT[validation.verdict]}>
          {VERDICT_LABEL[validation.verdict]}
        </Badge>
        <span className="text-sm text-muted-foreground">
          {validation.pearson === null ? (
            "correlation undefined"
          ) : (
            <>
              r = <span className="font-medium text-foreground">{signed(validation.pearson)}</span>
              {validation.ci95 ? (
                <>
                  {" "}
                  (95% CI {signed(validation.ci95.low)} to {signed(validation.ci95.high)})
                </>
              ) : null}
            </>
          )}
        </span>
        <span className="text-sm text-muted-foreground">
          over <span className="font-medium text-foreground">{validation.n}</span> paired decisions
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{validation.reason}</p>
    </div>
  );
}
