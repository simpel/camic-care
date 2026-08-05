-- Replace the single-purpose `initialGrantAt` claim with two grant markers
-- that track the exact (tier, period) credits were last granted for. Only the
-- grant path writes these, so the grant decision survives whichever webhook
-- event happens to write the subscription mirror first (the renewal/upgrade
-- race — see the doc comment on Subscription.grantedTierId in schema.prisma
-- and on applyGrantForState in packages/billing/src/sync.ts).
ALTER TABLE "subscription" DROP COLUMN IF EXISTS "initialGrantAt";
ALTER TABLE "subscription" ADD COLUMN "grantedTierId" TEXT;
ALTER TABLE "subscription" ADD COLUMN "grantedPeriodStart" TIMESTAMP(3);

-- Backfill: assume every existing subscription already received the grant for
-- its current tier+period (true for anything created under the old logic that
-- didn't lose the race). Setting the markers to the current state means the
-- next event is a no-op rather than a spurious full re-grant; any account that
-- *did* lose the race self-heals at its next renewal, when the period rolls
-- past this backfilled marker and the top-up fires correctly.
UPDATE "subscription"
SET "grantedTierId" = "tierId",
    "grantedPeriodStart" = "currentPeriodStart";
