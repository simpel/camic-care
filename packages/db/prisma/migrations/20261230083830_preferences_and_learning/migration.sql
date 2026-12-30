-- AlterTable
ALTER TABLE "follow_up" ADD COLUMN     "sortedAt" TIMESTAMP(3),
ADD COLUMN     "ways" TEXT[];

-- AlterTable
ALTER TABLE "goal" ADD COLUMN     "step" TEXT;

-- AlterTable
ALTER TABLE "moment" ADD COLUMN     "askAt" TIMESTAMP(3),
ADD COLUMN     "reasons" TEXT[];

-- AlterTable
ALTER TABLE "profile" ADD COLUMN     "hopeNote" TEXT,
ADD COLUMN     "hopes" TEXT[],
ADD COLUMN     "questions" TEXT,
ADD COLUMN     "startsWith" TEXT,
ADD COLUMN     "tone" TEXT;

-- CreateTable
CREATE TABLE "later" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "whatHappened" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "later_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_LaterToTeen" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_LaterToTeen_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "later_profileId_createdAt_idx" ON "later"("profileId", "createdAt");

-- CreateIndex
CREATE INDEX "later_chatId_idx" ON "later"("chatId");

-- CreateIndex
CREATE INDEX "_LaterToTeen_B_index" ON "_LaterToTeen"("B");

-- AddForeignKey
ALTER TABLE "later" ADD CONSTRAINT "later_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "later" ADD CONSTRAINT "later_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LaterToTeen" ADD CONSTRAINT "_LaterToTeen_A_fkey" FOREIGN KEY ("A") REFERENCES "later"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LaterToTeen" ADD CONSTRAINT "_LaterToTeen_B_fkey" FOREIGN KEY ("B") REFERENCES "teen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
