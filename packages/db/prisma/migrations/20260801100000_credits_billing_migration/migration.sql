-- Credits-based subscription billing: migration (see
-- docs/plans/credits-billing-migration.md).
--
-- HAND-WRITTEN (see packages/db/CLAUDE.md's guidance for agents without a
-- reachable dev database) — matches schema.prisma exactly.
--
-- PARTIAL CUTOVER — `billing_account` rows are PRESERVED. This file
-- originally wiped `subscription` AND `billing_account`, on the reasoning
-- that "there are no existing subscribers to migrate". That was true when it
-- was written; production has since accumulated real profiles, and wiping
-- `billing_account` turned out to be both unnecessary and destructive:
--
--   * Unnecessary — `billing_account` has no FK into `price_tier`. It needs a
--     column swap (soft-cap columns out, `creditsBalance` in), nothing more.
--     Only `subscription` was structurally blocked, by its NOT NULL `tierId`.
--   * Destructive — it holds `stripeCustomerId`, the ONLY mapping from a
--     Stripe customer back to a Profile. `sync.ts`'s `resolveProfileId`
--     resolves attribution through it, so deleting the row makes every
--     existing customer permanently unattributable: their webhooks come back
--     "unattributable", and a returning customer mints a duplicate Stripe
--     customer instead of matching the one they already have.
--
-- `subscription` rows ARE still deleted: `tierId` is NOT NULL with an FK, and
-- no `PriceTier` catalog exists at migration time to map an old `priceId`
-- onto (the catalog only appears once the one-time bootstrap script runs
-- post-deploy). Unlike a `BillingAccount`, a `Subscription` is fully
-- reconstructible — Stripe is the source of truth and a resync rebuilds it —
-- and because `billing_account` now survives, that resync can still attribute
-- itself to the right profile.
--
-- `free_paid_tier` is dropped outright — its replacement (a real
-- 100%-off-forever Stripe subscription, see packages/billing/src/comp.ts) is
-- a different mechanism entirely, not a column rename. Confirmed with the
-- product owner that no comped accounts exist to preserve.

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

-- 2. Partial cutover — only `subscription` is wiped (no tier to map onto).
--    `billing_account` is deliberately left alone; see the note above for why
--    deleting it is both unnecessary and unrecoverable.
DELETE FROM "subscription";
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

-- 6. Starting credit grant for profiles that predate the credits system.
--
-- Without this, every pre-existing profile lands on `creditsBalance = 0` (the
-- column default added in step 3), and `canUseLlm` is `creditsBalance > 0` —
-- so the moment this migration is deployed, every existing user is locked out
-- of every AI feature. Credits are otherwise only granted by free-tier
-- enrollment at signup or by a Stripe webhook, and neither fires for an
-- account that already exists, so nothing would ever unblock them.
--
-- ‼️ THE GRANT AMOUNT BELOW IS A PLACEHOLDER. Set it to the `credits` value in
-- the $0 PriceTier's Stripe metadata before this is promoted to production, so
-- an existing profile is treated exactly like a fresh free-tier signup. It
-- can't be read from the database here: the `price_tier` catalog is populated
-- post-deploy by the one-time bootstrap script, so at this point in the
-- migration the table exists but is empty.
--
-- ⚠️ THIS ONLY REACHES PROFILES THAT ALREADY HAVE A `billing_account` ROW —
-- i.e. those who previously went through checkout. A profile with no
-- `billing_account` cannot be given one here: `stripeCustomerId` is NOT NULL
-- and UNIQUE, and a real Stripe Customer can only be created through the
-- Stripe API. Those profiles still need `enrollFreeTier` run against them as a
-- separate post-deploy backfill script, which does not exist yet.
--
-- The ledger row is written in the same statement as the balance change, via
-- the CTE, matching the invariant `debitCredits` enforces at runtime: a
-- balance never moves without a `credit_transaction` row explaining it.
WITH granted AS (
    UPDATE "billing_account"
    SET "creditsBalance" = "creditsBalance" + 100,
        "updatedAt" = CURRENT_TIMESTAMP
    RETURNING "profileId", "creditsBalance"
)
INSERT INTO "credit_transaction" ("id", "profileId", "type", "amount", "balanceAfter", "note", "createdAt")
SELECT
    gen_random_uuid()::text,
    granted."profileId",
    'grant',
    100,
    granted."creditsBalance",
    'credits cutover: starting grant for a profile predating the credits system',
    CURRENT_TIMESTAMP
FROM granted;
