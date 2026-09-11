-- AlterTable: add techniqueId to practice_rating, drop threadId_phase unique constraint
DROP INDEX IF EXISTS "practice_rating_threadId_phase_key";
ALTER TABLE "practice_rating" ADD COLUMN "techniqueId" TEXT;
CREATE INDEX "practice_rating_techniqueId_idx" ON "practice_rating"("techniqueId");
CREATE INDEX "practice_rating_threadId_idx" ON "practice_rating"("threadId");
ALTER TABLE "practice_rating" ADD CONSTRAINT "practice_rating_techniqueId_fkey" FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Drop foreign keys and indexes on chat_thread
ALTER TABLE "chat_thread" DROP CONSTRAINT IF EXISTS "chat_thread_parentId_fkey";
DROP INDEX IF EXISTS "chat_thread_parentId_idx";
ALTER TABLE "chat_thread" DROP CONSTRAINT IF EXISTS "chat_thread_techniqueId_fkey";
DROP INDEX IF EXISTS "chat_thread_techniqueId_idx";

-- Drop columns on chat_thread
ALTER TABLE "chat_thread" DROP COLUMN IF EXISTS "parentId";
ALTER TABLE "chat_thread" DROP COLUMN IF EXISTS "kind";
ALTER TABLE "chat_thread" DROP COLUMN IF EXISTS "status";
ALTER TABLE "chat_thread" DROP COLUMN IF EXISTS "techniqueId";
ALTER TABLE "chat_thread" DROP COLUMN IF EXISTS "contextBrief";
ALTER TABLE "chat_thread" DROP COLUMN IF EXISTS "contextBriefOrigin";
ALTER TABLE "chat_thread" DROP COLUMN IF EXISTS "contextBriefTopicAt";

-- Drop unused enums
DROP TYPE IF EXISTS "ChatThreadKind";
DROP TYPE IF EXISTS "ChatThreadStatus";
DROP TYPE IF EXISTS "SessionContextOrigin";
