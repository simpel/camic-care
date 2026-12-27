-- CreateEnum
CREATE TYPE "IntakeStatus" AS ENUM ('not_started', 'in_progress', 'complete');

-- AlterTable: structured facts + intake state + the injected formulation.
-- Every column is nullable or defaulted: existing profiles predate the intake
-- conversation entirely, and a profile that has never been interviewed is a
-- first-class state (not_started), not a backfill problem.
ALTER TABLE "profile"
  ADD COLUMN "birthYear" INTEGER,
  ADD COLUMN "pronouns" TEXT,
  ADD COLUMN "occupation" TEXT,
  ADD COLUMN "intakeStatus" "IntakeStatus" NOT NULL DEFAULT 'not_started',
  ADD COLUMN "intakeCompletedAt" TIMESTAMP(3),
  ADD COLUMN "formulation" TEXT,
  ADD COLUMN "formulationUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "formulationStale" BOOLEAN NOT NULL DEFAULT false;

-- Profiles that already finished the old (since-removed) onboarding form are
-- still not intake'd — they answered a name field, not an interview — so they
-- deliberately stay 'not_started' and get the intake on their next visit.

-- CreateTable
CREATE TABLE "intake_note" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "intake_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "intake_note_profileId_idx" ON "intake_note"("profileId");

-- CreateIndex: one living note per topic — saveIntakeNote upserts on this.
CREATE UNIQUE INDEX "intake_note_profileId_topic_key" ON "intake_note"("profileId", "topic");

-- AddForeignKey
ALTER TABLE "intake_note" ADD CONSTRAINT "intake_note_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
