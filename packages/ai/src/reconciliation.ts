import { createGateway } from "@ai-sdk/gateway";
import { prisma } from "@repo/db";
import { getUsageCostSummary } from "@repo/db/queries";
import { MODEL_PRICES } from "./model-pricing";
import { refreshModelRateCache } from "./model-rate-cache";

/**
 * Self-correcting model rates (Phase 6, docs/plans/credit-metering-hardening.md).
 * Run daily from `apps/web/app/api/cron/reconcile-model-rates`.
 *
 * ⚠️ **This never touches `CREDIT_COST_MICRO_USD`, the tier catalog, or
 * anything Stripe-priced.** Those are fixed by design — see the warning box
 * in the plan doc. What this calibrates is `ModelRate`, i.e. **how much work
 * one credit buys** for a given model. A provider price increase makes calls
 * on that model debit more credits; it never changes what a credit costs or
 * what a subscriber pays. Floating the peg with observed cost is exactly
 * backwards and must never be added here.
 *
 * **The math.** A spend report gives one `totalCost` per model against both
 * input and output tokens together — splitting that into separate input and
 * output rates is underdetermined (one equation, two unknowns). Instead this
 * computes a single per-model **calibration factor**, `observed cost ÷
 * modeled cost` over the window, and scales the model's *existing* rate
 * shape (its current `ModelRate`, or the `MODEL_PRICES` seed if it has none
 * yet) by that factor uniformly across input/cachedInput/output. Exact,
 * degrades gracefully (a model with no evidence just keeps its current
 * shape), and auditable as one number per run.
 *
 * **Guardrails, all required by the plan doc:**
 * - *Bounded*: `AUTO_APPLY_DRIFT_BAND` — outside ±25%, record only. A 10x
 *   swing is far more likely a bug in this reconciliation (wrong model-name
 *   mapping, a partial spend report) than a real provider price change.
 * - *Asymmetric*: `AUTO_APPLY_DECREASES` — an increase protects margin and
 *   can apply automatically; a decrease gives margin away and is held for a
 *   human by default. One flag, documented here, if that posture ever
 *   changes.
 * - *Minimum sample*: `MIN_SAMPLE_SIZE` — a model with fewer requests than
 *   this in the window is skipped entirely (no `ModelRate` write, no
 *   `ModelRateAdjustment` row) rather than recalibrated off a handful of
 *   calls that could be one person's burst of traffic.
 * - *Audited*: every model that clears the sample threshold gets one
 *   `ModelRateAdjustment` row — applied or not — recording the window, the
 *   observed factor, the sample size, and the before/after rate.
 * - *Never retroactive*: this only ever writes `ModelRate` (the rate for
 *   *future* calls). `LlmUsage.costMicroUsd` rows are never touched — same
 *   frozen-at-write-time invariant `usageCost` already documents.
 */

/** Half-week either side of a real price change is plausible, so a window
 * this wide won't miss one; short enough that a genuine change is caught
 * within days, not weeks. Also gives light-traffic models more chances to
 * clear `MIN_SAMPLE_SIZE` than a single day would. */
export const RECONCILIATION_WINDOW_DAYS = 7;

/**
 * Auto-apply only within this drift band; wider than this is recorded for a
 * human instead. Matches the plan doc's "~±25%" verbatim — real published
 * provider price changes (the ones this exists to track) move a rate by
 * single-digit-to-low-double-digit percent; anything past ±25% is far more
 * likely a bug in this pipeline (wrong model-name join, a partial spend
 * report, a window straddling a provider outage) than an actual repricing.
 */
export const AUTO_APPLY_DRIFT_BAND = 0.25;

/**
 * Whether a within-band *decrease* is allowed to auto-apply. Off by default:
 * an increase protects margin (a call debits more credits, cost stays
 * covered), but a decrease gives margin away — every user's balance
 * stretches further while the subscription price hasn't moved. Recording it
 * for a human instead costs nothing (the current, safer rate keeps being
 * used) and the whole point of a calibration bug showing up as a spurious
 * "the model got cheaper" is that this is exactly the direction a bug is
 * likeliest to be wrong in a way that costs real money. Flip this only after
 * the pipeline has a track record of correct decreases to point at.
 */
export const AUTO_APPLY_DECREASES = false;

/**
 * A model needs at least this many requests in the window before its drift
 * is trusted enough to write anything at all. 30 is small-sample-statistics
 * folklore for "enough that one outlier call can't swing the average
 * unrecognizably" — a handful of calls (the plan doc's own phrase) could be
 * one background job's burst or one person's session, not a stable read on
 * what the provider is actually charging. Reachable within a week for any
 * model actually in `TIER_MODELS`; a model this quiet isn't worth
 * recalibrating anyway; it barely moves the bill either way.
 */
export const MIN_SAMPLE_SIZE = 30;

/** One spend-report row, trimmed to the fields this module reads — see
 * `@ai-sdk/gateway`'s own `GatewaySpendReportRow` for the full shape. Kept
 * as a narrow local type (not imported from the SDK) so this module's
 * dependency surface is exactly what it uses, and so a test double doesn't
 * have to satisfy fields it never reads. */
export type SpendReportRow = {
  model?: string;
  totalCost: number;
  requestCount?: number;
};

/** The one gateway method this module calls, as a narrow interface — lets a
 * test hand in a stub instead of hitting the real AI Gateway (and a real
 * `AI_GATEWAY_API_KEY`) on every run. */
export type GatewaySpendReport = {
  getSpendReport(params: {
    startDate: string;
    endDate: string;
    groupBy: "model";
  }): Promise<{ results: SpendReportRow[] }>;
};

export type ModelReconciliationResult = {
  model: string;
  sampleSize: number;
  /** `observed cost ÷ modeled cost` for this window. `NaN` when there was no
   * modeled-cost basis to divide by (see `reason`). */
  observedFactor: number;
  applied: boolean;
  reason: string;
};

export type ReconciliationSummary = {
  windowStart: Date;
  windowEnd: Date;
  /** Models with enough evidence to be evaluated at all (sample size cleared). */
  evaluated: number;
  applied: number;
  /** Evaluated but held for a human — out-of-band drift, or a decrease. */
  recorded: number;
  /** Had a spend-report row but never reached evaluation (below sample
   * threshold, or no local usage/seed to compare against). */
  skipped: number;
  results: ModelReconciliationResult[];
};

function toDateInputString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatPct(drift: number): string {
  return `${(drift * 100).toFixed(1)}%`;
}

/** The auto-apply / record-only / skip decision — pulled out of the main
 * loop since it's the one piece of pure logic worth unit-testing in
 * isolation from the DB/gateway plumbing around it. */
export function decideApplication(drift: number): { applied: boolean; reason: string } {
  if (Math.abs(drift) > AUTO_APPLY_DRIFT_BAND) {
    return {
      applied: false,
      reason: `drift ${formatPct(drift)} exceeds the ±${formatPct(AUTO_APPLY_DRIFT_BAND)} auto-apply band — recorded for review, not applied (more likely a reconciliation bug than a real price change)`,
    };
  }
  if (drift < 0 && !AUTO_APPLY_DECREASES) {
    return {
      applied: false,
      reason: `decrease of ${formatPct(Math.abs(drift))} is within band but requires human review — decreases give away margin, so they're never auto-applied by default (AUTO_APPLY_DECREASES)`,
    };
  }
  return {
    applied: true,
    reason:
      drift >= 0
        ? `increase of ${formatPct(drift)} within band — auto-applied (protects margin)`
        : `decrease of ${formatPct(Math.abs(drift))} within band — auto-applied (AUTO_APPLY_DECREASES is on)`,
  };
}

type RateShape = { input: number; cachedInput?: number; output: number };

function scaleRate(shape: RateShape, factor: number): RateShape {
  return {
    input: shape.input * factor,
    cachedInput: shape.cachedInput !== undefined ? shape.cachedInput * factor : undefined,
    output: shape.output * factor,
  };
}

/**
 * Runs one reconciliation pass: pulls the gateway's real spend for the
 * window, compares it against `SUM(LlmUsage.costMicroUsd)` for the same
 * window per model, and calibrates `ModelRate` for whichever models clear
 * every guardrail. Safe to call more than once for the same window — a
 * repeat run recomputes the same factor from the same evidence and reaches
 * the same decision (modulo `ModelRate` having moved between runs, which
 * only changes `calibrationFactor`'s cumulative value, not the logic).
 */
export async function reconcileModelRates(opts?: {
  gateway?: GatewaySpendReport;
  windowDays?: number;
  now?: Date;
}): Promise<ReconciliationSummary> {
  const now = opts?.now ?? new Date();
  const windowDays = opts?.windowDays ?? RECONCILIATION_WINDOW_DAYS;
  const windowEnd = now;
  const windowStart = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

  // Defaults to `createGateway()`, which reads `AI_GATEWAY_API_KEY` from the
  // environment itself (see @ai-sdk/gateway's `GatewayProviderSettings`) —
  // nothing here handles the key directly.
  const gateway = opts?.gateway ?? createGateway();

  const [spendReport, modeledUsage, existingRates] = await Promise.all([
    gateway.getSpendReport({
      startDate: toDateInputString(windowStart),
      endDate: toDateInputString(windowEnd),
      groupBy: "model",
    }),
    getUsageCostSummary({ from: windowStart, to: windowEnd }),
    prisma.modelRate.findMany(),
  ]);

  const modeledByModel = new Map(modeledUsage.byModel.map((row) => [row.model, row]));
  const existingByModel = new Map(existingRates.map((row) => [row.model, row]));

  const results: ModelReconciliationResult[] = [];
  let evaluated = 0;
  let applied = 0;
  let recorded = 0;
  let skipped = 0;
  let anyApplied = false;

  for (const row of spendReport.results) {
    if (!row.model) continue; // malformed row from a report not actually grouped by model

    const modeled = modeledByModel.get(row.model);
    const sampleSize = row.requestCount ?? modeled?.calls ?? 0;

    if (!modeled || modeled.costMicroUsd <= 0) {
      skipped++;
      results.push({
        model: row.model,
        sampleSize,
        observedFactor: Number.NaN,
        applied: false,
        reason: "no local modeled cost for this window — nothing to compare the gateway's spend against",
      });
      continue;
    }

    if (sampleSize < MIN_SAMPLE_SIZE) {
      skipped++;
      results.push({
        model: row.model,
        sampleSize,
        observedFactor: Number.NaN,
        applied: false,
        reason: `sample size ${sampleSize} below the minimum of ${MIN_SAMPLE_SIZE} — not enough evidence to recalibrate`,
      });
      continue;
    }

    const existing = existingByModel.get(row.model);
    const seed = MODEL_PRICES[row.model];
    const currentShape: RateShape | undefined = existing
      ? { input: existing.input, cachedInput: existing.cachedInput ?? undefined, output: existing.output }
      : seed
        ? { input: seed.input, cachedInput: seed.cachedInput, output: seed.output }
        : undefined;

    if (!currentShape) {
      skipped++;
      results.push({
        model: row.model,
        sampleSize,
        observedFactor: Number.NaN,
        applied: false,
        reason: "no MODEL_PRICES seed and no existing ModelRate — nothing to scale a factor against",
      });
      continue;
    }

    const modeledCostUsd = modeled.costMicroUsd / 1_000_000;
    const observedFactor = row.totalCost / modeledCostUsd;
    const drift = observedFactor - 1;

    evaluated++;
    const decision = decideApplication(drift);
    const nextShape = scaleRate(currentShape, observedFactor);

    if (decision.applied) {
      applied++;
      anyApplied = true;
      const cumulativeFactor = (existing?.calibrationFactor ?? 1.0) * observedFactor;
      await prisma.modelRate.upsert({
        where: { model: row.model },
        create: {
          model: row.model,
          input: nextShape.input,
          cachedInput: nextShape.cachedInput ?? null,
          output: nextShape.output,
          calibrationFactor: cumulativeFactor,
          lastAppliedAt: now,
        },
        update: {
          input: nextShape.input,
          cachedInput: nextShape.cachedInput ?? null,
          output: nextShape.output,
          calibrationFactor: cumulativeFactor,
          lastAppliedAt: now,
        },
      });
    } else {
      recorded++;
    }

    // Written whether or not it applied — the audit trail the plan doc
    // requires covers "recorded but held back" the same as "applied".
    await prisma.modelRateAdjustment.create({
      data: {
        model: row.model,
        windowStart,
        windowEnd,
        sampleSize,
        observedFactor,
        fromInput: existing?.input ?? null,
        fromCachedInput: existing?.cachedInput ?? null,
        fromOutput: existing?.output ?? null,
        toInput: nextShape.input,
        toCachedInput: nextShape.cachedInput ?? null,
        toOutput: nextShape.output,
        applied: decision.applied,
        reason: decision.reason,
      },
    });

    results.push({ model: row.model, sampleSize, observedFactor, applied: decision.applied, reason: decision.reason });
  }

  // Any applied write means the in-process rate cache is now stale for this
  // instance too — refresh it immediately rather than waiting out its TTL,
  // so the run that just calibrated a model sees its own write reflected
  // right away (mainly matters for the cron's own process, but cheap either
  // way; see model-rate-cache.ts).
  if (anyApplied) await refreshModelRateCache();

  return { windowStart, windowEnd, evaluated, applied, recorded, skipped, results };
}
