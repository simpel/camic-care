import { prisma } from "@repo/db";
import { getStripe } from "./stripe";
import { METER_EVENT_NAME, METER_VALUE_KEY } from "./plans";

/**
 * Report one LlmUsage row's token count to Stripe as a billing meter event,
 * then mark it reported. Safe to call more than once for the same row:
 * Stripe dedupes meter events by `identifier`, and this returns early if the
 * row is already marked reported.
 */
export async function reportUsageToStripe(usageRowId: string): Promise<void> {
  const row = await prisma.llmUsage.findUnique({ where: { id: usageRowId } });
  if (!row || row.reportedToStripeAt) return;

  const billingAccount = await prisma.billingAccount.findUnique({
    where: { profileId: row.profileId },
  });

  if (!billingAccount) {
    // No Stripe customer for this user (e.g. a dev/seed user never went
    // through checkout) — nothing to report. Mark it handled so the sweep
    // doesn't keep retrying forever.
    await prisma.llmUsage.update({
      where: { id: row.id },
      data: { reportedToStripeAt: new Date() },
    });
    return;
  }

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

  await prisma.llmUsage.update({
    where: { id: row.id },
    data: { reportedToStripeAt: new Date() },
  });
}

const SWEEP_STALE_MS = 60 * 60 * 1000;

/**
 * Re-report any LlmUsage rows that never made it to Stripe (a failed
 * request, a crash between the DB write and the API call, etc). Only
 * considers rows older than an hour so it doesn't race in-flight reports.
 * Intended to run on a cron. Returns the number of rows processed.
 */
export async function sweepUnreportedUsage(limit = 100): Promise<number> {
  const cutoff = new Date(Date.now() - SWEEP_STALE_MS);
  const rows = await prisma.llmUsage.findMany({
    where: {
      reportedToStripeAt: null,
      createdAt: { lt: cutoff },
    },
    take: limit,
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  for (const row of rows) {
    await reportUsageToStripe(row.id);
  }

  return rows.length;
}
