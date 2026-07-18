-- CreateTable
CREATE TABLE "mood_checkin" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mood_checkin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mood_checkin_userId_idx" ON "mood_checkin"("userId");

-- AddForeignKey
ALTER TABLE "mood_checkin" ADD CONSTRAINT "mood_checkin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
