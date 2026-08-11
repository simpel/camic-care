-- Split BillingAccount.creditMilliBalance into subscriptionMilliBalance
-- (this period's subscription grant, reset each renewal) and
-- topupMilliBalance (purchased/admin-granted credits, additive-only,
-- persists across renewals) — see the schema doc comment on BillingAccount.

-- AlterTable: add the two new balances, backfilling every existing balance
-- into subscriptionMilliBalance (correct: top-ups didn't exist before this
-- migration, so nothing pre-existing is topup-sourced).
ALTER TABLE "billing_account" ADD COLUMN "subscriptionMilliBalance" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "billing_account" ADD COLUMN "topupMilliBalance" INTEGER NOT NULL DEFAULT 0;
UPDATE "billing_account" SET "subscriptionMilliBalance" = "creditMilliBalance";
ALTER TABLE "billing_account" DROP COLUMN "creditMilliBalance";

-- AlterTable: record which bucket a CreditHold's estimate was drawn from, so
-- settle/release can refund into the same bucket a reservation took from.
-- Backfilled as fully subscription-sourced for the same "top-ups didn't
-- exist yet" reason above — any hold still open across this migration
-- predates topupMilliBalance entirely.
ALTER TABLE "credit_hold" ADD COLUMN "fromSubscriptionMilli" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "credit_hold" ADD COLUMN "fromTopupMilli" INTEGER NOT NULL DEFAULT 0;
UPDATE "credit_hold" SET "fromSubscriptionMilli" = "milliCredits";
