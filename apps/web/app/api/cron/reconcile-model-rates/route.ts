import { NextResponse } from "next/server";
import { reconcileModelRates } from "@repo/ai";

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
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const summary = await reconcileModelRates();

  console.log(
    `[cron/reconcile-model-rates] done evaluated=${summary.evaluated} applied=${summary.applied} recorded=${summary.recorded} skipped=${summary.skipped}`,
  );

  return NextResponse.json(summary);
}
