import { NextResponse } from "next/server";
import { pruneWebhookEventLog } from "@repo/billing";

/**
 * Trims the Stripe webhook idempotency ledger (`StripeWebhookEvent`) daily.
 *
 * Its own tiny cron because it used to ride along on `/api/cron/usage-sweep`,
 * which was removed with Stripe usage metering — pruning the ledger has
 * nothing to do with billing and shouldn't have depended on that route.
 */
export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const pruned = await pruneWebhookEventLog();
  console.log(`[cron/webhook-prune] done prunedEvents=${pruned}`);

  return NextResponse.json({ prunedEvents: pruned });
}
