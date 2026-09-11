import { NextResponse } from "next/server";
import { pruneWebhookEventLog } from "@repo/billing";
import { requireCronAuth } from "@/lib/cron-auth";

/**
 * Trims the Stripe webhook idempotency ledger (`StripeWebhookEvent`) daily.
 *
 * Its own tiny cron because it used to ride along on `/api/cron/usage-sweep`,
 * which was removed with Stripe usage metering — pruning the ledger has
 * nothing to do with billing and shouldn't have depended on that route.
 */
export async function GET(request: Request) {
  const unauthorized = requireCronAuth(request);
  if (unauthorized) return unauthorized;

  const pruned = await pruneWebhookEventLog();
  console.log(`[cron/webhook-prune] done prunedEvents=${pruned}`);

  return NextResponse.json({ prunedEvents: pruned });
}
