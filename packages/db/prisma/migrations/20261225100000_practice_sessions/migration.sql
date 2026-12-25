-- Practice sessions as a record of their own, plus the cache for the main
-- chat's opening. The second half reconstructs past practice.

-- CreateEnum
CREATE TYPE "PracticeSessionStatus" AS ENUM ('in_progress', 'completed');

-- CreateEnum
CREATE TYPE "PracticeSessionOrigin" AS ENUM ('main_chat', 'technique_page', 'invite', 'backfill');

-- AlterTable
ALTER TABLE "exercise_submission" ADD COLUMN     "sessionId" TEXT;

-- AlterTable
ALTER TABLE "practice_rating" ADD COLUMN     "sessionId" TEXT;

-- CreateTable
CREATE TABLE "practice_session" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "techniqueId" TEXT,
    "threadId" TEXT,
    "status" "PracticeSessionStatus" NOT NULL DEFAULT 'in_progress',
    "origin" "PracticeSessionOrigin" NOT NULL,
    "contextBrief" TEXT,
    "contextBriefTopicAt" TIMESTAMP(3),
    "outcomeSummary" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practice_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "home_opening" (
    "profileId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "generated" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "home_opening_pkey" PRIMARY KEY ("profileId")
);

-- CreateIndex
CREATE UNIQUE INDEX "practice_session_threadId_key" ON "practice_session"("threadId");

-- CreateIndex
CREATE INDEX "practice_session_profileId_startedAt_idx" ON "practice_session"("profileId", "startedAt");

-- CreateIndex
CREATE INDEX "practice_session_profileId_techniqueId_startedAt_idx" ON "practice_session"("profileId", "techniqueId", "startedAt");

-- CreateIndex
CREATE INDEX "practice_session_techniqueId_idx" ON "practice_session"("techniqueId");

-- CreateIndex
CREATE INDEX "exercise_submission_sessionId_idx" ON "exercise_submission"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "practice_rating_sessionId_phase_key" ON "practice_rating"("sessionId", "phase");

-- AddForeignKey
ALTER TABLE "exercise_submission" ADD CONSTRAINT "exercise_submission_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "practice_session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_rating" ADD CONSTRAINT "practice_rating_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "practice_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_session" ADD CONSTRAINT "practice_session_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_session" ADD CONSTRAINT "practice_session_techniqueId_fkey" FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_session" ADD CONSTRAINT "practice_session_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "chat_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "home_opening" ADD CONSTRAINT "home_opening_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One open session per technique: starting again resumes it, and a double tap
-- cannot open two. Partial, so Prisma's schema cannot express it.
CREATE UNIQUE INDEX "practice_session_one_open_per_technique"
  ON "practice_session"("profileId", "techniqueId")
  WHERE "status" = 'in_progress';

-- A session is finished exactly when it has a finish time.
ALTER TABLE "practice_session" ADD CONSTRAINT "practice_session_completed_at"
  CHECK (("status" = 'completed') = ("completedAt" IS NOT NULL));

-- ── Backfill ────────────────────────────────────────────────────────────────
-- Everything reconstructed is 'completed': whether an old session was ever
-- wrapped up was dropped with chat_thread.status, and reopening months-old
-- practice as "in progress" would be wrong for all of them.

-- 1. Sessions that had their own thread. chat_thread.techniqueId is gone, but
--    the main thread's start row still names the technique, and so does the
--    session's own opening line or its original title.
INSERT INTO "practice_session"
  ("id", "profileId", "techniqueId", "threadId", "status", "origin", "outcomeSummary", "startedAt", "completedAt", "updatedAt")
SELECT DISTINCT ON (t."id")
  'backfill-' || md5('thread:' || t."id"), t."profileId", k."id", t."id",
  'completed', 'backfill', t."outcomeSummary", t."createdAt", t."updatedAt", t."updatedAt"
FROM "chat_thread" t
JOIN "profile" p ON p."id" = t."profileId"
JOIN "technique" k ON (
  EXISTS (
    SELECT 1
    FROM "chat_message" m
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(m."parts") = 'array' THEN m."parts" ELSE '[]'::jsonb END
    ) part
    WHERE m."threadId" = p."mainThreadId"
      AND part->>'type' = 'tool-sessions_start'
      AND part->'output'->>'threadId' = t."id"
      AND (part->'output'->>'techniqueSlug' = k."slug" OR part->'output'->>'techniqueName' = k."name")
  )
  OR EXISTS (
    SELECT 1
    FROM "chat_message" m
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(m."parts") = 'array' THEN m."parts" ELSE '[]'::jsonb END
    ) part
    WHERE m."threadId" = t."id"
      AND m."role" = 'assistant'
      AND part->>'type' = 'text'
      AND position('Let''s work through **' || k."name" || '**' IN part->>'text') = 1
  )
  OR t."title" = k."name" || ' session'
)
WHERE p."mainThreadId" IS NOT NULL
  AND t."id" <> p."mainThreadId"
  AND EXISTS (SELECT 1 FROM "chat_message" m WHERE m."threadId" = t."id" AND m."role" = 'user')
ORDER BY t."id", k."id";

-- 2. Inline practice the assistant wrapped up in the main thread.
INSERT INTO "practice_session"
  ("id", "profileId", "techniqueId", "status", "origin", "outcomeSummary", "startedAt", "completedAt", "updatedAt")
SELECT DISTINCT ON (m."id")
  'backfill-' || md5('message:' || m."id"), t."profileId", k."id",
  'completed', 'backfill', part->'output'->>'outcomeSummary', m."createdAt", m."createdAt", m."createdAt"
FROM "chat_message" m
JOIN "chat_thread" t ON t."id" = m."threadId"
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(m."parts") = 'array' THEN m."parts" ELSE '[]'::jsonb END
) part
JOIN "technique" k ON k."slug" = part->'output'->>'techniqueSlug'
WHERE part->>'type' = 'tool-skill_complete'
  AND part->'output'->>'completed' = 'true'
ORDER BY m."id";

-- 3. Exercises saved without a wrap-up. An exercise serves several techniques,
--    so it only counts when the conversation around it names which one.
INSERT INTO "practice_session"
  ("id", "profileId", "techniqueId", "status", "origin", "outcomeSummary", "startedAt", "completedAt", "updatedAt")
SELECT
  'backfill-' || md5('submission:' || e."id"), e."profileId", k."id",
  'completed', 'backfill', e."summary", e."createdAt", e."createdAt", e."createdAt"
FROM "exercise_submission" e
CROSS JOIN LATERAL (
  SELECT part->>'techniqueSlug' AS slug
  FROM "chat_message" m
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(m."parts") = 'array' THEN m."parts" ELSE '[]'::jsonb END
  ) part
  WHERE m."threadId" = e."threadId"
    AND m."createdAt" BETWEEN e."createdAt" - INTERVAL '3 hours' AND e."createdAt" + INTERVAL '10 minutes'
    AND part->>'techniqueSlug' IS NOT NULL
  ORDER BY abs(extract(epoch FROM m."createdAt" - e."createdAt"))
  LIMIT 1
) near
JOIN "technique" k ON k."slug" = near.slug
JOIN "technique_exercise" x ON x."techniqueId" = k."id" AND x."exerciseId" = e."exerciseId"
WHERE NOT EXISTS (
  SELECT 1 FROM "practice_session" s
  WHERE s."profileId" = e."profileId"
    AND s."techniqueId" = k."id"
    AND (s."threadId" = e."threadId"
      OR abs(extract(epoch FROM s."completedAt" - e."createdAt")) < 3 * 3600)
);

-- 4. Hang exercises on the session they belong to: same thread, or the nearest
--    inline session for a technique that uses this exercise.
UPDATE "exercise_submission" e
SET "sessionId" = (
  SELECT s."id"
  FROM "practice_session" s
  JOIN "technique_exercise" x ON x."techniqueId" = s."techniqueId" AND x."exerciseId" = e."exerciseId"
  WHERE s."profileId" = e."profileId"
    AND s."threadId" IS NULL
    AND abs(extract(epoch FROM s."completedAt" - e."createdAt")) < 3 * 3600
  ORDER BY abs(extract(epoch FROM s."completedAt" - e."createdAt")), s."id"
  LIMIT 1
);
UPDATE "exercise_submission" e
SET "sessionId" = s."id"
FROM "practice_session" s
WHERE s."threadId" = e."threadId";

-- 5. The same for before and after readings. Each phase keeps one per session:
--    the first reading before, the last one after.
WITH matched AS (
  SELECT r."id" AS rating_id, r."phase", r."createdAt", near.session_id
  FROM "practice_rating" r
  CROSS JOIN LATERAL (
    SELECT s."id" AS session_id
    FROM "practice_session" s
    WHERE s."profileId" = r."profileId"
      AND (s."threadId" = r."threadId"
        OR (s."threadId" IS NULL
          AND (r."techniqueId" IS NULL OR r."techniqueId" = s."techniqueId")
          AND s."completedAt" BETWEEN r."createdAt" - INTERVAL '30 minutes' AND r."createdAt" + INTERVAL '3 hours'))
    ORDER BY (s."threadId" IS NOT NULL) DESC, abs(extract(epoch FROM s."completedAt" - r."createdAt")), s."id"
    LIMIT 1
  ) near
), ranked AS (
  SELECT rating_id, session_id, row_number() OVER (
    PARTITION BY session_id, "phase"
    ORDER BY CASE WHEN "phase" = 'pre' THEN "createdAt" END ASC,
             CASE WHEN "phase" = 'post' THEN "createdAt" END DESC,
             rating_id
  ) AS n
  FROM matched
)
UPDATE "practice_rating" r
SET "sessionId" = ranked.session_id,
    "techniqueId" = COALESCE(r."techniqueId", s."techniqueId")
FROM ranked
JOIN "practice_session" s ON s."id" = ranked.session_id
WHERE ranked.rating_id = r."id" AND ranked.n = 1;

-- An inline session began no later than its first reading.
UPDATE "practice_session" s
SET "startedAt" = LEAST(s."startedAt", r."createdAt")
FROM "practice_rating" r
WHERE r."sessionId" = s."id" AND r."phase" = 'pre' AND s."threadId" IS NULL;
