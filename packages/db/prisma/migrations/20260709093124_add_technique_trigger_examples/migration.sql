-- AlterTable
ALTER TABLE "technique" ADD COLUMN     "triggerExamples" TEXT[] DEFAULT ARRAY[]::TEXT[];
