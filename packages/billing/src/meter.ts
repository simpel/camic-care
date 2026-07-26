import { prisma } from "@repo/db";
import { getStripe } from "./stripe";
import { METER_EVENT_NAME, METER_VALUE_KEY } from "./plans";

/**
 * Stripe rejects meter events whose timestamp is more than 35 days in the
 * past (`timestamp_too_far_in_past`). A row older than that can never be
 * reported, no matter how many times we try.
 *
 * We stop a margin short of the hard limit so a row is retired deliberately
 * by the sweep rather than by an API rejection we'd have to parse out of an
 * error message.
 */
const MAX_BACKDATE_DAYS = 33;
const MAX_BACKDATE_MS = MAX_BACKDATE_DAYS * 24 * 60 * 60 * 1000;

/**
 * How many failed attempts a row gets before it's retired as unreportable.
 * Bounded so a row failing for a reason we didn't anticipate stops consuming
 * sweep budget on every run instead of retrying forever.
 */
const MAX_REPORT_ATTEMPTS = 5;

export type ReportOutcome =
  | "reported" // sent to Stripe
  | "skipped" // nothing to send: no billing account, or already handled
  | "unreportable" // permanently retired, will not be retried
  | "failed"; // transient — left for the next sweep

/** Mark a row as permanently unreportable, with the reason, for diagnosis. */
async function retire(rowId: string, reason: string): Promise<void> {
  await prisma.llmUsage.update({
    where: { id: rowId },
    data: { unreportableAt: new Date(), reportError: reason.slice(0, 500) },
  });
}

/**
 * Report one LlmUsage row's token count to Stripe as a billing meter event,
 * then mark it reported. Safe to call more than once for the same row:
 * Stripe dedupes meter events by `identifier` (we pass the row id), and this
 * returns early if the row is already marked reported.
 *
 * Returns an outcome rather than throwing on a Stripe rejection, so a caller
 * sweeping many rows can keep going. It still throws on an unexpected *local*
 * failure (e.g. the database is unreachable), which the caller can't route
 * around anyway.
 */
export async function reportUsageToStripe(usageRowId: string): Promise<ReportOutcome> {
  const row = await prisma.llmUsage.findUnique({ where: { id: usageRowId } });
  if (!row || row.reportedToStripeAt || row.unreportableAt) return "skipped";

  const billingAccount = await prisma.billingAccount.findUnique({
    where: { profileId: row.profileId },
  });

  if (!billingAccount) {
    // No Stripe customer for this user (e.g. a dev/seed user, or a
    // FreePaidTier grant that never went through checkout) — nothing to
    // report. Mark it handled so the sweep doesn't keep retrying forever.
    await prisma.llmUsage.update({
      where: { id: row.id },
      data: { reportedToStripeAt: new Date() },
    });
    return "skipped";
  }

  // Past Stripe's backdating window: retire it rather than let it sit at the
  // head of the sweep queue failing on every run.
  const ageMs = Date.now() - row.createdAt.getTime();
  if (ageMs > MAX_BACKDATE_MS) {
    await retire(
      row.id,
      `older than ${MAX_BACKDATE_DAYS}d (${Math.floor(ageMs / 86_400_000)}d) — outside Stripe's meter backdating window`,
    );
    return "unreportable";
  }

  try {
    const stripe = getStripe();
    await stripe.billing.meterEvents.create({
      event_name: METER_EVENT_NAME,
      identifier: row.id,
      payload: {
        stripe_customer_id: billingAccount.stripeCustomerId,
        [METER_VALUE_KEY]: String(row.totalTokens),
      },
      timestamp: Math.floor(row.createdAt.getTime() / 1000),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const attempts = row.reportAttempts + 1;

    if (attempts >= MAX_REPORT_ATTEMPTS) {
      await retire(row.id, `${attempts} failed attempts; last error: ${message}`);
      return "unreportable";
    }

    await prisma.llmUsage.update({
      where: { id: row.id },
      data: { reportAttempts: attempts, reportError: message.slice(0, 500) },
    });
    return "failed";
  }

  await prisma.llmUsage.update({
    where: { id: row.id },
    data: { reportedToStripeAt: new Date() },
  });
  return "reported";
}

/**
 * Only consider rows older than this, so the sweep never races a report
 * that's still in flight on the request path.
 */
const SWEEP_STALE_MS = 60 * 60 * 1000;

export type SweepResult = {
  /** Rows examined this run. */
  processed: number;
  reported: number;
  skipped: number;
  unreportable: number;
  failed: number;
  /** True if we filled `limit` — there is more to do, so run again sooner. */
  moreAvailable: boolean;
};

/**
 * Re-report any LlmUsage rows that never made it to Stripe (a failed request,
 * a crash between the DB write and the API call, a frozen serverless
 * instance). Intended to run on its own cron.
 *
 * Every row is isolated: one row that cannot be reported must never stop the
 * rest from being reported. Before this was per-row, a single permanently
 * failing row at the head of the queue (rows are processed oldest-first) threw
 * out of the loop on every run and silently halted all metered billing.
 */
export async function sweepUnreportedUsage(limit = 500): Promise<SweepResult> {
  const cutoff = new Date(Date.now() - SWEEP_STALE_MS);
  const rows = await prisma.llmUsage.findMany({
    where: {
      reportedToStripeAt: null,
      unreportableAt: null,
      createdAt: { lt: cutoff },
    },
    take: limit,
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  const result: SweepResult = {
    processed: rows.length,
    reported: 0,
    skipped: 0,
    unreportable: 0,
    failed: 0,
    moreAvailable: rows.length === limit,
  };

  for (const row of rows) {
    try {
      result[await reportUsageToStripe(row.id)] += 1;
    } catch (err) {
      // A local/database failure rather than a Stripe rejection. Count it and
      // keep going — the next run picks the row up again.
      result.failed += 1;
      console.error(`[usage-sweep] unexpected failure reporting ${row.id}`, err);
    }
  }

  if (result.unreportable > 0 || result.failed > 0) {
    console.error(
      `[usage-sweep] ${result.unreportable} row(s) retired as unreportable, ${result.failed} still failing — metered revenue is being lost, inspect llm_usage.reportError`,
    );
  }

  return result;
}

/**
 * How long a processed webhook event id is kept. Stripe stops retrying a
 * delivery after ~3 days, so anything older can never be redelivered and the
 * row can't be needed for deduplication any more.
 */
const WEBHOOK_EVENT_RETENTION_DAYS = 30;

/**
 * Trim the webhook idempotency ledger, which is otherwise append-only and
 * grows without bound.
 *
 * Only *completed* rows are deleted. A row still missing `completedAt` is a
 * claim whose work never succeeded — keeping it is the signal that something
 * needs looking at, and deleting it would erase the evidence.
 */
export async function pruneWebhookEventLog(): Promise<number> {
  const cutoff = new Date(Date.now() - WEBHOOK_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await prisma.stripeWebhookEvent.deleteMany({
    where: { completedAt: { not: null, lt: cutoff } },
  });

  const stuck = await prisma.stripeWebhookEvent.count({
    where: { completedAt: null, processedAt: { lt: cutoff } },
  });
  if (stuck > 0) {
    console.error(
      `[webhook-prune] ${stuck} webhook event(s) claimed but never completed and now past Stripe's retry window — subscription state may be stale for those customers`,
    );
  }

  return count;
}
