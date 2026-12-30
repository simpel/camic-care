/*
  Warnings:

  - You are about to drop the `event_chat` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "TeenAge" AS ENUM ('from13to15', 'from16to17', 'other');

-- CreateEnum
CREATE TYPE "FollowUpLead" AS ENUM ('helped', 'noticed', 'hardest');

-- DropForeignKey
ALTER TABLE "chat_turn" DROP CONSTRAINT "chat_turn_chatId_fkey";

-- DropForeignKey
ALTER TABLE "event_chat" DROP CONSTRAINT "event_chat_profileId_fkey";

-- AlterTable
ALTER TABLE "goal" ADD COLUMN     "doneAt" TIMESTAMP(3);

-- DropTable
DROP TABLE "event_chat";

-- CreateTable
CREATE TABLE "teen" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "age" "TeenAge",
    "identity" TEXT,
    "color" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "script" TEXT NOT NULL,
    "scriptVersion" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" "ChatStatus" NOT NULL DEFAULT 'open',
    "whatHappened" TEXT,
    "happenedOn" DATE,
    "momentId" TEXT,
    "goalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follow_up" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "momentId" TEXT,
    "goalId" TEXT,
    "happened" TEXT NOT NULL,
    "lead" "FollowUpLead" NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follow_up_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_MomentToTeen" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_MomentToTeen_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ChatToTeen" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ChatToTeen_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_GoalToTeen" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_GoalToTeen_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "teen_profileId_idx" ON "teen"("profileId");

-- CreateIndex
CREATE INDEX "chat_profileId_updatedAt_idx" ON "chat"("profileId", "updatedAt");

-- CreateIndex
CREATE INDEX "chat_momentId_idx" ON "chat"("momentId");

-- CreateIndex
CREATE INDEX "chat_goalId_idx" ON "chat"("goalId");

-- CreateIndex
CREATE INDEX "follow_up_profileId_createdAt_idx" ON "follow_up"("profileId", "createdAt");

-- CreateIndex
CREATE INDEX "follow_up_momentId_idx" ON "follow_up"("momentId");

-- CreateIndex
CREATE INDEX "follow_up_goalId_idx" ON "follow_up"("goalId");

-- CreateIndex
CREATE INDEX "_MomentToTeen_B_index" ON "_MomentToTeen"("B");

-- CreateIndex
CREATE INDEX "_ChatToTeen_B_index" ON "_ChatToTeen"("B");

-- CreateIndex
CREATE INDEX "_GoalToTeen_B_index" ON "_GoalToTeen"("B");

-- AddForeignKey
ALTER TABLE "teen" ADD CONSTRAINT "teen_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat" ADD CONSTRAINT "chat_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat" ADD CONSTRAINT "chat_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat" ADD CONSTRAINT "chat_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_turn" ADD CONSTRAINT "chat_turn_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up" ADD CONSTRAINT "follow_up_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up" ADD CONSTRAINT "follow_up_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follow_up" ADD CONSTRAINT "follow_up_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_MomentToTeen" ADD CONSTRAINT "_MomentToTeen_A_fkey" FOREIGN KEY ("A") REFERENCES "moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_MomentToTeen" ADD CONSTRAINT "_MomentToTeen_B_fkey" FOREIGN KEY ("B") REFERENCES "teen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ChatToTeen" ADD CONSTRAINT "_ChatToTeen_A_fkey" FOREIGN KEY ("A") REFERENCES "chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ChatToTeen" ADD CONSTRAINT "_ChatToTeen_B_fkey" FOREIGN KEY ("B") REFERENCES "teen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GoalToTeen" ADD CONSTRAINT "_GoalToTeen_A_fkey" FOREIGN KEY ("A") REFERENCES "goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GoalToTeen" ADD CONSTRAINT "_GoalToTeen_B_fkey" FOREIGN KEY ("B") REFERENCES "teen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
