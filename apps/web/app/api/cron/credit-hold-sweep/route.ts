import { NextResponse } from "next/server";
import { sweepStaleHolds } from "@repo/billing";

/**
 * Releases `CreditHold` rows left behind by a call whose process died
 * mid-request (crash, deploy, timeout) before it could settle or release its
 * own hold — Phase 5's reserve->call->settle model
 * (docs/plans/credit-metering-hardening.md, D4) means every held estimate is
 * already off the user's balance the moment the hold exists, so an orphaned
 * hold is a stuck debit, not just stale bookkeeping.
 *
 * `STALE_HOLD_MINUTES` is deliberately looser than any real call: nothing in
 * this repo runs anywhere near 15 minutes (chat's `maxDuration` is 120s), so
 * a hold surviving that long can only mean the process that reserved it is
 * gone, not that it's still working.
 *
 * The cutoff is not the same thing as the cadence. This runs **daily**, not
 * every 15 minutes, because the Vercel Hobby plan caps cron at one run per day
 * — so in the worst case an orphaned hold ties up its estimate for ~24h before
 * being reclaimed. That's a couple of credits on one profile, and only after a
 * process actually died mid-call, which Phase 1's `consumeStream()` already
 * makes rare. Keep the cutoff at 15 minutes regardless: it exists to avoid
 * releasing a hold out from under a call that's still running, and lowering
 * the cadence must never mean widening that window.
 */
const STALE_HOLD_MINUTES = 15;

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const releasedHolds = await sweepStaleHolds(STALE_HOLD_MINUTES);
  console.log(`[cron/credit-hold-sweep] done releasedHolds=${releasedHolds}`);

  return NextResponse.json({ releasedHolds });
}
