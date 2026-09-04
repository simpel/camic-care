import { NextResponse } from "next/server";
import { runPolicyTraining } from "@/src/features/api/cron/policy-training/train";

/**
 * Nightly policy training.
 *
 * Thin by design — everything decidable and everything arithmetical is in
 * `@repo/ai/jitai` (pure, unit-tested), the promotion rule in `promotion.ts`
 * included. What is left here is auth and a log line, matching
 * `retrieval-calibration`.
 *
 * Scheduled at 05:15 UTC, after `reward-accrual` at 04:45: a decision without a
 * settled reward is invisible to training, so running before the accrual would
 * train on yesterday's data every night and never see the most recent day at
 * all.
 *
 * **This is the second job in the product that changes what people are shown
 * without a human in the loop, and it is the more consequential one.**
 * `retrieval-calibration` moves a threshold within a hand-set band; this can
 * replace the policy outright. What makes that acceptable is the stack of
 * refusals in `decide.ts` and the fact that `PolicyConfig.learningEnabled`
 * gates the last step — a run still fits, still evaluates, and still records
 * what it *would* have done with the switch off, which is how the switch gets
 * turned on with evidence rather than optimism.
 */

/** A fit over up to twenty thousand rows, plus a Monte-Carlo evaluation of two
 * policies over each of them. Comfortably inside this in practice; the ceiling
 * is here because the row count grows with usage and the failure mode of
 * guessing low is a run that dies halfway with a candidate written and no
 * verdict recorded. */
export const maxDuration = 300;

export async function GET(request: Request) {
  // Fail closed: an unset or empty CRON_SECRET rejects every request rather
  // than reading as "no auth required".
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();

  try {
    const result = await runPolicyTraining();
    console.log(
      `[cron/policy-training] done runId=${result.runId} promoted=${result.promoted} ` +
        `rowsConsidered=${result.rowsConsidered} rowsUsed=${result.rowsUsed} ` +
        `candidate=${result.candidatePolicyVersionId ?? "none"} ` +
        `proxy=${result.proxyVerdict} ` +
        `durationMs=${Date.now() - started} reason="${result.reason}"`,
    );
    return NextResponse.json(result);
  } catch (err) {
    // Loud, and a 500. Unlike a chat turn there is nobody waiting on this, so
    // there is no reason to degrade gracefully — a training run that failed
    // should look failed, because the alternative is a night that silently
    // did nothing and left no row saying so.
    console.error("[cron/policy-training] failed", err);
    return NextResponse.json({ error: "training failed" }, { status: 500 });
  }
}
