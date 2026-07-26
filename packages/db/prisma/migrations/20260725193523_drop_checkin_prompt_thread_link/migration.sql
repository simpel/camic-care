/*
  Warnings:

  - You are about to drop the column `threadId` on the `weekly_checkin_prompt` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "weekly_checkin_prompt" DROP CONSTRAINT "weekly_checkin_prompt_threadId_fkey";

-- DropIndex
DROP INDEX "weekly_checkin_prompt_threadId_key";

-- AlterTable
ALTER TABLE "weekly_checkin_prompt" DROP COLUMN "threadId";
