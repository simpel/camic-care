import { NextResponse } from "next/server";
import { reconcileModelRates } from "@repo/ai";
import { requireCronAuth } from "@/lib/cron-auth";

/**
 * Self-correcting model rates (Phase 6, docs/plans/credit-metering-hardening.md):
 * compares the AI Gateway's real spend against `SUM(LlmUsage.costMicroUsd)`
 * per model over a trailing window and calibrates `ModelRate` for whichever
 * models clear the guardrails (bounded drift, asymmetric auto-apply,
 * minimum sample) — see `packages/ai/src/reconciliation.ts` for the full
 * guardrail rationale and math.
 *
 * This only ever adjusts **how much work one credit buys** for a model. It
 * never touches `CREDIT_COST_MICRO_USD`, the tier catalog, or anything
 * Stripe-priced — see the warning box in the plan doc and the doc comment on
 * `reconcileModelRates` before changing anything here.
 */
export async function GET(request: Request) {
  const unauthorized = requireCronAuth(request);
  if (unauthorized) return unauthorized;

  const summary = await reconcileModelRates();

  console.log(
    `[cron/reconcile-model-rates] done evaluated=${summary.evaluated} applied=${summary.applied} recorded=${summary.recorded} skipped=${summary.skipped}`,
  );

  return NextResponse.json(summary);
}
