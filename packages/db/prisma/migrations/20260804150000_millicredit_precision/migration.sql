-- Phase 3 (docs/plans/credit-metering-hardening.md): millicredit precision.
--
-- Moves the internal unit of account from whole credits to millicredits
-- (1 credit = 1000 millicredits, @repo/billing's CREDIT_SUBUNITS) so that
-- `ceil()`-rounding a call's cost up to the credit no longer *is* the pricing
-- on small calls (a 147 microUSD extraction call was rounding up to a full
-- credit — a ~34x markup; see P4 in the plan doc). The user-facing credit is
-- unchanged: every display path divides back down before showing a number.
--
-- Three columns move, each multiplied by 1000 and renamed in the same
-- statement so a stale reader fails loudly (unknown column) instead of
-- silently reading a millicredit number as whole credits:
--   BillingAccount.creditsBalance   -> creditMilliBalance
--   CreditTransaction.amount        -> milliAmount
--   CreditTransaction.balanceAfter  -> milliBalanceAfter
--   CreditHold.credits              -> milliCredits
--
-- CreditHold is renamed too even though Phase 3's original spec (written
-- before Phase 5 landed) didn't mention it by name — Phase 5 shipped first,
-- so CreditHold.credits already exists holding whole-credit estimates that
-- get compared/added directly against BillingAccount.creditsBalance in
-- entitlements.ts. Leaving it as whole credits while the balance moves to
-- millicredits would silently corrupt every reserve/settle by 1000x.
--
-- Postgres has no single "rename + retype + multiply" statement, so this is
-- three steps per column: add the new column, backfill it as
-- `old_value * 1000` (existing rows only — there are no legacy values to
-- preserve as-is, unlike the credits-billing-migration's balance-preserving
-- cutover), then drop the old column. Doing it as ADD+backfill+DROP rather
-- than RENAME+multiply-in-place means a crash mid-migration leaves both old
-- and new columns present (recoverable) rather than a half-multiplied column
-- with no way to tell which rows were already scaled.

-- 1. billing_account.creditsBalance -> creditMilliBalance
ALTER TABLE "billing_account" ADD COLUMN "creditMilliBalance" INTEGER NOT NULL DEFAULT 0;
UPDATE "billing_account" SET "creditMilliBalance" = "creditsBalance" * 1000;
ALTER TABLE "billing_account" DROP COLUMN "creditsBalance";

-- 2. credit_transaction.amount -> milliAmount, balanceAfter -> milliBalanceAfter
ALTER TABLE "credit_transaction" ADD COLUMN "milliAmount" INTEGER;
ALTER TABLE "credit_transaction" ADD COLUMN "milliBalanceAfter" INTEGER;
UPDATE "credit_transaction" SET "milliAmount" = "amount" * 1000, "milliBalanceAfter" = "balanceAfter" * 1000;
ALTER TABLE "credit_transaction" ALTER COLUMN "milliAmount" SET NOT NULL;
ALTER TABLE "credit_transaction" ALTER COLUMN "milliBalanceAfter" SET NOT NULL;
ALTER TABLE "credit_transaction" DROP COLUMN "amount";
ALTER TABLE "credit_transaction" DROP COLUMN "balanceAfter";

-- 3. credit_hold.credits -> milliCredits
ALTER TABLE "credit_hold" ADD COLUMN "milliCredits" INTEGER;
UPDATE "credit_hold" SET "milliCredits" = "credits" * 1000;
ALTER TABLE "credit_hold" ALTER COLUMN "milliCredits" SET NOT NULL;
ALTER TABLE "credit_hold" DROP COLUMN "credits";

-- No change needed for the literal `100` starting grant in
-- 20260801100000_credits_billing_migration: that migration is already
-- applied everywhere it will ever run (production has never run it and never
-- will, per the promotion-hazard note at the top of the plan doc; the dev
-- branch that did run it is what this migration itself is verified against).
-- Its `creditsBalance = creditsBalance + 100` wrote whole credits into what
-- was, at the time, a whole-credit column — those rows get the same x1000
-- scaling as every other pre-existing balance above, correctly turning that
-- grant into 100000 millicredits along with everything else.
