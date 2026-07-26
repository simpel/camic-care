-- Check-in tags stop being a fixed enum and become free-form strings, plus a
-- per-profile cache for the LLM-generated vocabulary that now supplies them.
--
-- The DDL below is Prisma's own diff output with ONE deliberate correction, the
-- unsafe-migration edit packages/db/CLAUDE.md sanctions: Prisma emitted
--
--     ALTER TABLE "mood_checkin" DROP COLUMN "tags",
--     ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
--
-- which discards every tag anyone has ever recorded. Postgres can cast an enum
-- array straight to text[], so an in-place ALTER ... TYPE preserves them. The
-- default has to be dropped first and re-added after, since the existing one is
-- typed to the enum being removed.

-- AlterTable: enum[] -> text[], preserving existing values
ALTER TABLE "mood_checkin" ALTER COLUMN "tags" DROP DEFAULT;
ALTER TABLE "mood_checkin" ALTER COLUMN "tags" TYPE TEXT[] USING "tags"::TEXT[];
ALTER TABLE "mood_checkin" ALTER COLUMN "tags" SET DEFAULT ARRAY[]::TEXT[];

-- DropEnum: now unreferenced
DROP TYPE "CheckinTag";

-- CreateTable
CREATE TABLE "checkin_tag_vocabulary" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "model" TEXT,
    "inputHash" TEXT NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkin_tag_vocabulary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "checkin_tag_vocabulary_profileId_key" ON "checkin_tag_vocabulary"("profileId");

-- AddForeignKey
ALTER TABLE "checkin_tag_vocabulary" ADD CONSTRAINT "checkin_tag_vocabulary_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
