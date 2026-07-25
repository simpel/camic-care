/*
  Warnings:

  - You are about to drop the `checkin_reminder` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `checkin_reminder_preference` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "checkin_reminder" DROP CONSTRAINT "checkin_reminder_profileId_fkey";

-- DropForeignKey
ALTER TABLE "checkin_reminder_preference" DROP CONSTRAINT "checkin_reminder_preference_profileId_fkey";

-- AlterTable
ALTER TABLE "weekly_checkin_preference" ADD COLUMN     "cadence" "ReminderCadence" NOT NULL DEFAULT 'weekly';

-- DropTable
DROP TABLE "checkin_reminder";

-- DropTable
DROP TABLE "checkin_reminder_preference";
