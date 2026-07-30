import { prisma } from "@repo/db";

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
