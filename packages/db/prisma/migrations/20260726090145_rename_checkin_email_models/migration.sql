-- Pure rename: WeeklyCheckinPreference -> CheckinEmailPreference,
-- WeeklyCheckinPrompt -> CheckinPrompt, ReminderCadence -> CheckinCadence.
-- The check-in email is no longer weekly-only (it carries an off/daily/weekly
-- cadence) and the reminder system it absorbed is gone, so the old names
-- described neither thing.
--
-- Hand-edited from Prisma's generated draft, which is what
-- `prisma migrate dev --create-only` exists for (see packages/db/CLAUDE.md's
-- unsafe-migration workflow). Prisma cannot detect a rename: it diffed the
-- schema and emitted DROP TABLE + CREATE TABLE for both tables, which would
-- have discarded every stored check-in email preference and every send/claim
-- row in production. ALTER ... RENAME preserves all of it.
--
-- Constraints and indexes are renamed too. Postgres keeps them attached
-- across a table rename but keeps their old names, while Prisma derives the
-- expected names from the model — leaving them would surface as permanent
-- drift on the next `migrate dev`.

-- Enum. Values ('daily', 'weekly', 'off') are unchanged: "weekly" is still an
-- honest cadence value, it just no longer describes the whole feature.
ALTER TYPE "ReminderCadence" RENAME TO "CheckinCadence";

-- checkin_email_preference (was weekly_checkin_preference)
ALTER TABLE "weekly_checkin_preference" RENAME TO "checkin_email_preference";
ALTER INDEX "weekly_checkin_preference_pkey" RENAME TO "checkin_email_preference_pkey";
ALTER INDEX "weekly_checkin_preference_profileId_key" RENAME TO "checkin_email_preference_profileId_key";
ALTER TABLE "checkin_email_preference" RENAME CONSTRAINT "weekly_checkin_preference_profileId_fkey" TO "checkin_email_preference_profileId_fkey";

-- checkin_prompt (was weekly_checkin_prompt)
ALTER TABLE "weekly_checkin_prompt" RENAME TO "checkin_prompt";
ALTER INDEX "weekly_checkin_prompt_pkey" RENAME TO "checkin_prompt_pkey";
ALTER INDEX "weekly_checkin_prompt_checkinId_key" RENAME TO "checkin_prompt_checkinId_key";
ALTER INDEX "weekly_checkin_prompt_profileId_createdAt_idx" RENAME TO "checkin_prompt_profileId_createdAt_idx";
ALTER INDEX "weekly_checkin_prompt_profileId_periodStart_key" RENAME TO "checkin_prompt_profileId_periodStart_key";
ALTER TABLE "checkin_prompt" RENAME CONSTRAINT "weekly_checkin_prompt_profileId_fkey" TO "checkin_prompt_profileId_fkey";
ALTER TABLE "checkin_prompt" RENAME CONSTRAINT "weekly_checkin_prompt_checkinId_fkey" TO "checkin_prompt_checkinId_fkey";
