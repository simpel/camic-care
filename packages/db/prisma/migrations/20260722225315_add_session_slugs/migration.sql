-- AlterTable
ALTER TABLE "conversation_summary" ADD COLUMN "slug" TEXT;

-- AlterTable
ALTER TABLE "chat_thread" ADD COLUMN "slug" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "conversation_summary_slug_key" ON "conversation_summary"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "chat_thread_slug_key" ON "chat_thread"("slug");
