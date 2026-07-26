import { NextResponse } from "next/server";
import { pruneWebhookEventLog, sweepUnreportedUsage } from "@repo/billing";

/**
 * Reconciles LLM usage that never made it to Stripe's billing meter, and
 * trims the webhook idempotency ledger.
 *
 * This has its own schedule (hourly, see /vercel.json) rather than riding on
 * the end of the daily reports cron, for three reasons:
 *
 *  1. **Throughput.** The old arrangement swept at most 100 rows once a day,
 *     a hard ceiling on recovery. A backlog bigger than that could never
 *     drain, and rows aging past Stripe's 35-day backdating window become
 *     permanently unbillable.
 *  2. **Invoice timing.** Subscriptions renew on their own anchor, not at
 *     06:00 UTC. Usage swept after an invoice finalises isn't on that
 *     invoice. Hourly keeps the worst-case lag to about an hour.
 *  3. **Coupling.** Billing correctness shouldn't depend on an email
 *     feature succeeding: if the reports drain hit its time budget or threw,
 *     the sweep never ran at all.
 */
export const maxDuration = 300;

/**
 * Rows per invocation. Generous because each row is one small Stripe call and
 * the sweep is the only thing running here — the point is that a backlog can
 * actually drain rather than trickle.
 */
const SWEEP_LIMIT = 500;

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  const sweep = await sweepUnreportedUsage(SWEEP_LIMIT);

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
