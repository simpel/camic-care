-- Credits-based subscription billing: migration (see
-- docs/plans/credits-billing-migration.md).
--
-- HAND-WRITTEN (see packages/db/CLAUDE.md's guidance for agents without a
-- reachable dev database) — matches schema.prisma exactly.
--
-- CLEAN CUTOVER, NOT A BACKFILL: per the plan's "Out of scope" section,
-- "there are no existing subscribers to migrate" is a deliberate product
-- decision, not an oversight. `subscription`/`billing_account` rows (if any)
-- are wiped rather than mapped onto the new tier model, since there is no
-- `PriceTier` catalog yet to map a `priceId` onto (that only exists once the
-- one-time bootstrap script runs post-deploy) and no old data is considered
-- worth preserving. `free_paid_tier` is dropped outright — its replacement
-- (a real 100%-off-forever Stripe subscription, see
-- packages/billing/src/comp.ts) is a different mechanism entirely, not a
-- column rename.

-- 1. New price_tier table — the Stripe-catalog mirror every Subscription
--    will reference. Created before the subscription/billing_account
--    changes below since subscription.tierId needs it to exist for its FK.
CREATE TABLE "price_tier" (
    "id" TEXT NOT NULL,
    "stripePriceId" TEXT NOT NULL,
    "stripeProductId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "unitAmountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "price_tier_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "price_tier_stripePriceId_key" ON "price_tier"("stripePriceId");

-- 2. Clean cutover — wipe rows with no tier to map onto (see note above).
DELETE FROM "subscription";
DELETE FROM "billing_account";
DROP TABLE "free_paid_tier";

-- 3. billing_account: soft-cap columns retired, creditsBalance added.
ALTER TABLE "billing_account" DROP COLUMN "overageOptIn";
ALTER TABLE "billing_account" DROP COLUMN "overageCapCents";
ALTER TABLE "billing_account" ADD COLUMN "creditsBalance" INTEGER NOT NULL DEFAULT 0;

-- 4. subscription: flat priceId replaced by a tierId FK into price_tier.
--    Safe to add NOT NULL directly (no rows survive step 2 to backfill).
ALTER TABLE "subscription" DROP COLUMN "priceId";
ALTER TABLE "subscription" ADD COLUMN "tierId" TEXT NOT NULL;
CREATE INDEX "subscription_tierId_idx" ON "subscription"("tierId");
ALTER TABLE "subscription" ADD CONSTRAINT "subscription_tierId_fkey" FOREIGN KEY ("tierId") REFERENCES "price_tier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 5. credit_transaction — the ledger riding along with every credits write.
CREATE TABLE "credit_transaction" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_transaction_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "credit_transaction_profileId_createdAt_idx" ON "credit_transaction"("profileId", "createdAt");

ALTER TABLE "credit_transaction" ADD CONSTRAINT "credit_transaction_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
