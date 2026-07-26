import { NextResponse } from "next/server";
import { pruneWebhookEventLog, sweepUnreportedUsage } from "@repo/billing";

/**
 * Reconciles LLM usage that never made it to Stripe's billing meter, and
 * trims the webhook idempotency ledger.
 *
 * This has its own daily schedule (see /vercel.json) rather than riding on the
 * end of the reports cron, for two reasons that hold regardless of frequency:
 *
 *  1. **Throughput.** The old arrangement swept at most 100 rows, once, at the
 *     tail of another job — a hard ceiling on recovery. A backlog bigger than
 *     that could never drain, and rows aging past Stripe's 35-day backdating
 *     window become permanently unbillable. This route instead drains in
 *     batches until the queue is empty or the time budget runs out.
 *  2. **Coupling.** Billing correctness shouldn't depend on an email feature
 *     succeeding: if the reports drain hit its time budget or threw, the sweep
 *     never ran at all.
 *
 * **Known limitation of the daily schedule.** Subscriptions renew on their own
 * anchor, not at 02:00 UTC, so usage recovered here can land after the invoice
 * for that period has finalised — billed late, or not at all. Sub-daily crons
 * aren't available on the current plan, so the mitigation is to keep the
 * primary path healthy (the awaited `reportUsageToStripe` on every LLM call,
 * which is what makes this route recovery rather than the main mechanism) and
 * to alert on `moreAvailable`.
 */
export const maxDuration = 300;

/**
 * Ceiling on rows per invocation. High because each row is one small Stripe
 * call, and with only one run a day the point is that a real backlog can
 * actually drain rather than trickle.
 */
const MAX_ROWS_PER_RUN = 5000;

/**
 * Stop starting new batches once this much of maxDuration is spent, leaving
 * headroom for the in-flight batch and the prune to finish cleanly.
 */
const TIME_BUDGET_MS = 240_000;

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  const sweep = await sweepUnreportedUsage(MAX_ROWS_PER_RUN, {
    timeBudgetMs: TIME_BUDGET_MS,
  });

  // Best-effort: a failure to prune the log must not fail the sweep, which is
  // the part that moves money.
  let pruned = 0;
  try {
    pruned = await pruneWebhookEventLog();
  } catch (err) {
    console.error("[cron/usage-sweep] failed to prune webhook event log", err);
  }

  console.log(
    `[cron/usage-sweep] done processed=${sweep.processed} reported=${sweep.reported} skipped=${sweep.skipped} unreportable=${sweep.unreportable} failed=${sweep.failed} moreAvailable=${sweep.moreAvailable} prunedEvents=${pruned} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({ ...sweep, prunedEvents: pruned });
}
