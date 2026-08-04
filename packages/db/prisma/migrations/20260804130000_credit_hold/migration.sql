-- CreateTable: reserve->call->settle holds against BillingAccount.creditsBalance
-- (Phase 5, docs/plans/credit-metering-hardening.md). Every column NOT NULL —
-- a hold with no profile/feature/amount isn't a hold, and there's no existing
-- data to migrate (this table starts empty).
CREATE TABLE "credit_hold" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_hold_pkey" PRIMARY KEY ("id")
);

-- Looked up per-profile (nothing yet, but mirrors credit_transaction's
-- profileId index) and by age (the sweeper's "older than N minutes" query).
CREATE INDEX "credit_hold_profileId_idx" ON "credit_hold"("profileId");
CREATE INDEX "credit_hold_createdAt_idx" ON "credit_hold"("createdAt");

ALTER TABLE "credit_hold" ADD CONSTRAINT "credit_hold_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
