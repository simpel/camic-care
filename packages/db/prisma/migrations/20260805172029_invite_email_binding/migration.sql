-- Bind every InviteCode to a single email (Notion/Superhuman-style invites),
-- replacing the useCount/maxUses multi-redemption model with a single
-- consumedAt/consumedByUserId stamp set by the auth hook at account-creation
-- time. Safe to backfill destructively: production has zero InviteCode rows
-- (verified before writing this migration); any rows in dev/preview without
-- a resolvable email are disposable.

-- 1. Add the new column nullable first so we can backfill it.
ALTER TABLE "invite_code" ADD COLUMN "email" TEXT;

-- 2. Backfill from the linked waitlist entry, if any.
UPDATE "invite_code" ic
SET "email" = we."email"
FROM "waitlist_entry" we
WHERE we."inviteCodeId" = ic."id";

-- 3. Anything still unresolved is an orphaned/anonymous code with no way to
--    know who it belongs to — drop it.
DELETE FROM "invite_code" WHERE "email" IS NULL;

-- 4. Now safe to enforce.
ALTER TABLE "invite_code" ALTER COLUMN "email" SET NOT NULL;
CREATE INDEX "invite_code_email_idx" ON "invite_code"("email");

-- 5. Replace the use-count model with a single consumption stamp.
ALTER TABLE "invite_code" DROP COLUMN "maxUses";
ALTER TABLE "invite_code" DROP COLUMN "useCount";
ALTER TABLE "invite_code" ADD COLUMN "consumedAt" TIMESTAMP(3);
ALTER TABLE "invite_code" ADD COLUMN "consumedByUserId" TEXT;
