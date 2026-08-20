-- A thread's older history folded into one rolling recap, so a chat turn can
-- send a bounded window of recent messages without simply forgetting what came
-- before it. Written by the thread-compaction cron
-- (apps/web/app/api/cron/thread-compaction) — see the model's doc comment in
-- schema.prisma for why this isn't ConversationSummary.
CREATE TABLE "thread_compaction" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "throughMessageId" TEXT NOT NULL,
    "messageCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "thread_compaction_pkey" PRIMARY KEY ("id")
);

-- One rolling row per thread: the cron upserts on this rather than appending a
-- new recap each pass.
CREATE UNIQUE INDEX "thread_compaction_threadId_key" ON "thread_compaction"("threadId");

ALTER TABLE "thread_compaction" ADD CONSTRAINT "thread_compaction_threadId_fkey"
    FOREIGN KEY ("threadId") REFERENCES "chat_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;
