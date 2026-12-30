-- CreateEnum
CREATE TYPE "Recognised" AS ENUM ('yes', 'partly', 'no');

-- AlterTable
ALTER TABLE "moment" ADD COLUMN     "situations" TEXT[],
ADD COLUMN     "sortedAt" TIMESTAMP(3),
ADD COLUMN     "strength" INTEGER;

-- CreateTable
CREATE TABLE "pattern_answer" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "teenId" TEXT,
    "key" TEXT NOT NULL,
    "answer" "Recognised" NOT NULL,
    "count" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pattern_answer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pattern_answer_profileId_key_key" ON "pattern_answer"("profileId", "key");

-- AddForeignKey
ALTER TABLE "pattern_answer" ADD CONSTRAINT "pattern_answer_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pattern_answer" ADD CONSTRAINT "pattern_answer_teenId_fkey" FOREIGN KEY ("teenId") REFERENCES "teen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
