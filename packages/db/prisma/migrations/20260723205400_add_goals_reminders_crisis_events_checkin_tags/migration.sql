-- CreateEnum
CREATE TYPE "CheckinTag" AS ENUM ('sleep', 'social', 'work_stress', 'physical_symptoms');

-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('mentioned', 'progressing', 'achieved');

-- CreateEnum
CREATE TYPE "GoalSource" AS ENUM ('extracted', 'manual');

-- CreateEnum
CREATE TYPE "ReminderCadence" AS ENUM ('daily', 'weekly', 'off');

-- AlterTable
ALTER TABLE "mood_checkin" ADD COLUMN     "tags" "CheckinTag"[] NOT NULL DEFAULT ARRAY[]::"CheckinTag"[];

-- CreateTable
CREATE TABLE "goal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" "GoalStatus" NOT NULL,
    "source" "GoalSource" NOT NULL,
    "firstMentioned" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMentioned" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crisis_signal_event" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crisis_signal_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checkin_reminder_preference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "cadence" "ReminderCadence" NOT NULL DEFAULT 'weekly',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "checkin_reminder_preference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checkin_reminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cadence" "ReminderCadence" NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkin_reminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "goal_userId_idx" ON "goal"("userId");

-- CreateIndex
CREATE INDEX "crisis_signal_event_userId_idx" ON "crisis_signal_event"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "checkin_reminder_preference_userId_key" ON "checkin_reminder_preference"("userId");

-- CreateIndex
CREATE INDEX "checkin_reminder_userId_createdAt_idx" ON "checkin_reminder"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "checkin_reminder_userId_periodStart_key" ON "checkin_reminder"("userId", "periodStart");

-- AddForeignKey
ALTER TABLE "goal" ADD CONSTRAINT "goal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crisis_signal_event" ADD CONSTRAINT "crisis_signal_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkin_reminder_preference" ADD CONSTRAINT "checkin_reminder_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checkin_reminder" ADD CONSTRAINT "checkin_reminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
