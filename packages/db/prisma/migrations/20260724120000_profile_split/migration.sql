-- Profile split: move all user-owned data + billing off `user` onto a new
-- `profile` table, and give `user` a required `profileId`.
--
-- HAND-WRITTEN (not `prisma migrate dev` output): the environment this was
-- authored in had no database. It is data-preserving and idempotent-safe to
-- run once via `prisma migrate deploy`. See docs/decisions/profile-vs-user.md.
--
-- Backfill trick: each existing user gets exactly one profile whose id EQUALS
-- the user's id. That makes every data row's new profileId identical to its
-- existing userId, so each table backfills with a plain `profileId = userId`
-- and no lookup table is needed. (New profiles created by the app after this
-- migration get their own cuids; the id equality only matters for this
-- backfill.)

-- 1. New profile table.
CREATE TABLE "profile" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "onboardedAt" TIMESTAMP(3),

    CONSTRAINT "profile_pkey" PRIMARY KEY ("id")
);

-- 2. One profile per existing user (id = user.id). Seed the in-app identity
--    from the user; existing non-anonymous users are marked already onboarded
--    so they are NOT sent through the new /onboarding gate on next visit.
INSERT INTO "profile" ("id", "createdAt", "updatedAt", "name", "email", "onboardedAt")
SELECT "id", "createdAt", "updatedAt", "name", "email",
       CASE WHEN "isAnonymous" IS TRUE THEN NULL ELSE now() END
FROM "user";

-- 3. user.profileId -> profile.
ALTER TABLE "user" ADD COLUMN "profileId" TEXT;
UPDATE "user" SET "profileId" = "id";
ALTER TABLE "user" ALTER COLUMN "profileId" SET NOT NULL;
CREATE INDEX "user_profileId_idx" ON "user"("profileId");
ALTER TABLE "user" ADD CONSTRAINT "user_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Re-point every user-owned table from user -> profile. Pattern per table:
--    add profileId, backfill (= userId), NOT NULL, drop old FK + index(es) +
--    column, add new FK + index(es).

-- technique_usage
ALTER TABLE "technique_usage" ADD COLUMN "profileId" TEXT;
UPDATE "technique_usage" SET "profileId" = "userId";
ALTER TABLE "technique_usage" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "technique_usage" DROP CONSTRAINT "technique_usage_userId_fkey";
DROP INDEX "technique_usage_userId_idx";
ALTER TABLE "technique_usage" DROP COLUMN "userId";
CREATE INDEX "technique_usage_profileId_idx" ON "technique_usage"("profileId");
ALTER TABLE "technique_usage" ADD CONSTRAINT "technique_usage_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- conversation_summary
ALTER TABLE "conversation_summary" ADD COLUMN "profileId" TEXT;
UPDATE "conversation_summary" SET "profileId" = "userId";
ALTER TABLE "conversation_summary" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "conversation_summary" DROP CONSTRAINT "conversation_summary_userId_fkey";
DROP INDEX "conversation_summary_userId_idx";
ALTER TABLE "conversation_summary" DROP COLUMN "userId";
CREATE INDEX "conversation_summary_profileId_idx" ON "conversation_summary"("profileId");
ALTER TABLE "conversation_summary" ADD CONSTRAINT "conversation_summary_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- mood_checkin
ALTER TABLE "mood_checkin" ADD COLUMN "profileId" TEXT;
UPDATE "mood_checkin" SET "profileId" = "userId";
ALTER TABLE "mood_checkin" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "mood_checkin" DROP CONSTRAINT "mood_checkin_userId_fkey";
DROP INDEX "mood_checkin_userId_idx";
ALTER TABLE "mood_checkin" DROP COLUMN "userId";
CREATE INDEX "mood_checkin_profileId_idx" ON "mood_checkin"("profileId");
ALTER TABLE "mood_checkin" ADD CONSTRAINT "mood_checkin_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- goal
ALTER TABLE "goal" ADD COLUMN "profileId" TEXT;
UPDATE "goal" SET "profileId" = "userId";
ALTER TABLE "goal" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "goal" DROP CONSTRAINT "goal_userId_fkey";
DROP INDEX "goal_userId_idx";
ALTER TABLE "goal" DROP COLUMN "userId";
CREATE INDEX "goal_profileId_idx" ON "goal"("profileId");
ALTER TABLE "goal" ADD CONSTRAINT "goal_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- mcp_tool_event
ALTER TABLE "mcp_tool_event" ADD COLUMN "profileId" TEXT;
UPDATE "mcp_tool_event" SET "profileId" = "userId";
ALTER TABLE "mcp_tool_event" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "mcp_tool_event" DROP CONSTRAINT "mcp_tool_event_userId_fkey";
DROP INDEX "mcp_tool_event_userId_idx";
ALTER TABLE "mcp_tool_event" DROP COLUMN "userId";
CREATE INDEX "mcp_tool_event_profileId_idx" ON "mcp_tool_event"("profileId");
ALTER TABLE "mcp_tool_event" ADD CONSTRAINT "mcp_tool_event_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- crisis_signal_event
ALTER TABLE "crisis_signal_event" ADD COLUMN "profileId" TEXT;
UPDATE "crisis_signal_event" SET "profileId" = "userId";
ALTER TABLE "crisis_signal_event" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "crisis_signal_event" DROP CONSTRAINT "crisis_signal_event_userId_fkey";
DROP INDEX "crisis_signal_event_userId_idx";
ALTER TABLE "crisis_signal_event" DROP COLUMN "userId";
CREATE INDEX "crisis_signal_event_profileId_idx" ON "crisis_signal_event"("profileId");
ALTER TABLE "crisis_signal_event" ADD CONSTRAINT "crisis_signal_event_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- billing_account (unique)
ALTER TABLE "billing_account" ADD COLUMN "profileId" TEXT;
UPDATE "billing_account" SET "profileId" = "userId";
ALTER TABLE "billing_account" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "billing_account" DROP CONSTRAINT "billing_account_userId_fkey";
DROP INDEX "billing_account_userId_key";
ALTER TABLE "billing_account" DROP COLUMN "userId";
CREATE UNIQUE INDEX "billing_account_profileId_key" ON "billing_account"("profileId");
ALTER TABLE "billing_account" ADD CONSTRAINT "billing_account_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- subscription (unique)
ALTER TABLE "subscription" ADD COLUMN "profileId" TEXT;
UPDATE "subscription" SET "profileId" = "userId";
ALTER TABLE "subscription" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "subscription" DROP CONSTRAINT "subscription_userId_fkey";
DROP INDEX "subscription_userId_key";
ALTER TABLE "subscription" DROP COLUMN "userId";
CREATE UNIQUE INDEX "subscription_profileId_key" ON "subscription"("profileId");
ALTER TABLE "subscription" ADD CONSTRAINT "subscription_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- free_paid_tier (unique)
ALTER TABLE "free_paid_tier" ADD COLUMN "profileId" TEXT;
UPDATE "free_paid_tier" SET "profileId" = "userId";
ALTER TABLE "free_paid_tier" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "free_paid_tier" DROP CONSTRAINT "free_paid_tier_userId_fkey";
DROP INDEX "free_paid_tier_userId_key";
ALTER TABLE "free_paid_tier" DROP COLUMN "userId";
CREATE UNIQUE INDEX "free_paid_tier_profileId_key" ON "free_paid_tier"("profileId");
ALTER TABLE "free_paid_tier" ADD CONSTRAINT "free_paid_tier_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- llm_usage (composite index profileId, createdAt)
ALTER TABLE "llm_usage" ADD COLUMN "profileId" TEXT;
UPDATE "llm_usage" SET "profileId" = "userId";
ALTER TABLE "llm_usage" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "llm_usage" DROP CONSTRAINT "llm_usage_userId_fkey";
DROP INDEX "llm_usage_userId_createdAt_idx";
ALTER TABLE "llm_usage" DROP COLUMN "userId";
CREATE INDEX "llm_usage_profileId_createdAt_idx" ON "llm_usage"("profileId", "createdAt");
ALTER TABLE "llm_usage" ADD CONSTRAINT "llm_usage_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- insight (composite unique profileId, kind, windowDays)
ALTER TABLE "insight" ADD COLUMN "profileId" TEXT;
UPDATE "insight" SET "profileId" = "userId";
ALTER TABLE "insight" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "insight" DROP CONSTRAINT "insight_userId_fkey";
DROP INDEX "insight_userId_kind_windowDays_key";
ALTER TABLE "insight" DROP COLUMN "userId";
CREATE UNIQUE INDEX "insight_profileId_kind_windowDays_key" ON "insight"("profileId", "kind", "windowDays");
ALTER TABLE "insight" ADD CONSTRAINT "insight_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- narrative_report (composite unique + composite index)
ALTER TABLE "narrative_report" ADD COLUMN "profileId" TEXT;
UPDATE "narrative_report" SET "profileId" = "userId";
ALTER TABLE "narrative_report" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "narrative_report" DROP CONSTRAINT "narrative_report_userId_fkey";
DROP INDEX "narrative_report_userId_cadence_periodStart_key";
DROP INDEX "narrative_report_userId_createdAt_idx";
ALTER TABLE "narrative_report" DROP COLUMN "userId";
CREATE UNIQUE INDEX "narrative_report_profileId_cadence_periodStart_key" ON "narrative_report"("profileId", "cadence", "periodStart");
CREATE INDEX "narrative_report_profileId_createdAt_idx" ON "narrative_report"("profileId", "createdAt");
ALTER TABLE "narrative_report" ADD CONSTRAINT "narrative_report_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- report_preference (unique)
ALTER TABLE "report_preference" ADD COLUMN "profileId" TEXT;
UPDATE "report_preference" SET "profileId" = "userId";
ALTER TABLE "report_preference" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "report_preference" DROP CONSTRAINT "report_preference_userId_fkey";
DROP INDEX "report_preference_userId_key";
ALTER TABLE "report_preference" DROP COLUMN "userId";
CREATE UNIQUE INDEX "report_preference_profileId_key" ON "report_preference"("profileId");
ALTER TABLE "report_preference" ADD CONSTRAINT "report_preference_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- checkin_reminder_preference (unique)
ALTER TABLE "checkin_reminder_preference" ADD COLUMN "profileId" TEXT;
UPDATE "checkin_reminder_preference" SET "profileId" = "userId";
ALTER TABLE "checkin_reminder_preference" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "checkin_reminder_preference" DROP CONSTRAINT "checkin_reminder_preference_userId_fkey";
DROP INDEX "checkin_reminder_preference_userId_key";
ALTER TABLE "checkin_reminder_preference" DROP COLUMN "userId";
CREATE UNIQUE INDEX "checkin_reminder_preference_profileId_key" ON "checkin_reminder_preference"("profileId");
ALTER TABLE "checkin_reminder_preference" ADD CONSTRAINT "checkin_reminder_preference_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- checkin_reminder (composite unique + composite index)
ALTER TABLE "checkin_reminder" ADD COLUMN "profileId" TEXT;
UPDATE "checkin_reminder" SET "profileId" = "userId";
ALTER TABLE "checkin_reminder" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "checkin_reminder" DROP CONSTRAINT "checkin_reminder_userId_fkey";
DROP INDEX "checkin_reminder_userId_periodStart_key";
DROP INDEX "checkin_reminder_userId_createdAt_idx";
ALTER TABLE "checkin_reminder" DROP COLUMN "userId";
CREATE UNIQUE INDEX "checkin_reminder_profileId_periodStart_key" ON "checkin_reminder"("profileId", "periodStart");
CREATE INDEX "checkin_reminder_profileId_createdAt_idx" ON "checkin_reminder"("profileId", "createdAt");
ALTER TABLE "checkin_reminder" ADD CONSTRAINT "checkin_reminder_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- chat_thread (composite index profileId, updatedAt)
ALTER TABLE "chat_thread" ADD COLUMN "profileId" TEXT;
UPDATE "chat_thread" SET "profileId" = "userId";
ALTER TABLE "chat_thread" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "chat_thread" DROP CONSTRAINT "chat_thread_userId_fkey";
DROP INDEX "chat_thread_userId_updatedAt_idx";
ALTER TABLE "chat_thread" DROP COLUMN "userId";
CREATE INDEX "chat_thread_profileId_updatedAt_idx" ON "chat_thread"("profileId", "updatedAt");
ALTER TABLE "chat_thread" ADD CONSTRAINT "chat_thread_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- weekly_checkin_preference (unique)
ALTER TABLE "weekly_checkin_preference" ADD COLUMN "profileId" TEXT;
UPDATE "weekly_checkin_preference" SET "profileId" = "userId";
ALTER TABLE "weekly_checkin_preference" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "weekly_checkin_preference" DROP CONSTRAINT "weekly_checkin_preference_userId_fkey";
DROP INDEX "weekly_checkin_preference_userId_key";
ALTER TABLE "weekly_checkin_preference" DROP COLUMN "userId";
CREATE UNIQUE INDEX "weekly_checkin_preference_profileId_key" ON "weekly_checkin_preference"("profileId");
ALTER TABLE "weekly_checkin_preference" ADD CONSTRAINT "weekly_checkin_preference_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- weekly_checkin_prompt (composite unique + composite index)
ALTER TABLE "weekly_checkin_prompt" ADD COLUMN "profileId" TEXT;
UPDATE "weekly_checkin_prompt" SET "profileId" = "userId";
ALTER TABLE "weekly_checkin_prompt" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "weekly_checkin_prompt" DROP CONSTRAINT "weekly_checkin_prompt_userId_fkey";
DROP INDEX "weekly_checkin_prompt_userId_periodStart_key";
DROP INDEX "weekly_checkin_prompt_userId_createdAt_idx";
ALTER TABLE "weekly_checkin_prompt" DROP COLUMN "userId";
CREATE UNIQUE INDEX "weekly_checkin_prompt_profileId_periodStart_key" ON "weekly_checkin_prompt"("profileId", "periodStart");
CREATE INDEX "weekly_checkin_prompt_profileId_createdAt_idx" ON "weekly_checkin_prompt"("profileId", "createdAt");
ALTER TABLE "weekly_checkin_prompt" ADD CONSTRAINT "weekly_checkin_prompt_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
