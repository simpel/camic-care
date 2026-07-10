-- AlterTable
ALTER TABLE "technique" ADD COLUMN     "benefitSummary" TEXT,
ADD COLUMN     "bestForSummary" TEXT,
ADD COLUMN     "durationMinutes" INTEGER,
ADD COLUMN     "icon" TEXT,
ADD COLUMN     "safetyNote" TEXT,
ADD COLUMN     "tagline" TEXT;

-- AlterTable
ALTER TABLE "technique_variable" ADD COLUMN     "placeholder" TEXT;
