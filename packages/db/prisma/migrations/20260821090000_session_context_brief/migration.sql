-- CreateEnum
CREATE TYPE "SessionContextOrigin" AS ENUM ('conversation', 'technique_page', 'invite');

-- AlterTable
ALTER TABLE "chat_thread" ADD COLUMN     "contextBrief" TEXT,
ADD COLUMN     "contextBriefOrigin" "SessionContextOrigin",
ADD COLUMN     "contextBriefTopicAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "session_invite" ADD COLUMN     "contextBrief" TEXT,
ADD COLUMN     "contextBriefTopicAt" TIMESTAMP(3);
