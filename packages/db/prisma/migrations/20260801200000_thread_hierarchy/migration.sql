-- Thread hierarchy data model (#114): ChatThread gains kind/status/
-- parentId/techniqueId, Profile gains mainThreadId.

-- 1. kind: every existing chat_thread row predates the session concept,
--    so each one is semantically a main thread. Backfill via a temporary
--    default, then drop it so all future inserts must pass kind explicitly.
CREATE TYPE "ChatThreadKind" AS ENUM ('main', 'session');
ALTER TABLE "chat_thread" ADD COLUMN "kind" "ChatThreadKind" NOT NULL DEFAULT 'main';
ALTER TABLE "chat_thread" ALTER COLUMN "kind" DROP DEFAULT;

-- 2. status: session-only (in_progress/completed). Nullable — main
--    threads never have one, no separate "abandoned" state. No backfill:
--    existing rows correctly land on NULL.
CREATE TYPE "ChatThreadStatus" AS ENUM ('in_progress', 'completed');
ALTER TABLE "chat_thread" ADD COLUMN "status" "ChatThreadStatus";

-- 3. techniqueId: nullable FK to technique (Restrict, matching the
--    technique.schoolId/categoryId convention for required-reference
--    tables). Nullable since main threads have no technique.
ALTER TABLE "chat_thread" ADD COLUMN "techniqueId" TEXT;
CREATE INDEX "chat_thread_techniqueId_idx" ON "chat_thread"("techniqueId");
ALTER TABLE "chat_thread" ADD CONSTRAINT "chat_thread_techniqueId_fkey"
  FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 4. parentId: self-relation, cascade delete (deleting a main thread
--    deletes its session children). Nullable — main threads have no parent.
ALTER TABLE "chat_thread" ADD COLUMN "parentId" TEXT;
CREATE INDEX "chat_thread_parentId_idx" ON "chat_thread"("parentId");
ALTER TABLE "chat_thread" ADD CONSTRAINT "chat_thread_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "chat_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Profile.mainThreadId: unique pointer, set lazily on first message.
--    No default/backfill possible or needed — existing profiles stay
--    unlinked until their next chat turn re-sets this lazily (see
--    apps/web/app/api/chat/route.ts).
ALTER TABLE "profile" ADD COLUMN "mainThreadId" TEXT;
CREATE UNIQUE INDEX "profile_mainThreadId_key" ON "profile"("mainThreadId");
ALTER TABLE "profile" ADD CONSTRAINT "profile_mainThreadId_fkey"
  FOREIGN KEY ("mainThreadId") REFERENCES "chat_thread"("id") ON DELETE SET NULL ON UPDATE CASCADE;
