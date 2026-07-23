-- CreateTable
CREATE TABLE "weekly_checkin_preference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weekly_checkin_preference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_checkin_prompt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),
    "score" INTEGER,
    "checkinId" TEXT,
    "threadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weekly_checkin_prompt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "weekly_checkin_preference_userId_key" ON "weekly_checkin_preference"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_checkin_prompt_checkinId_key" ON "weekly_checkin_prompt"("checkinId");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_checkin_prompt_threadId_key" ON "weekly_checkin_prompt"("threadId");

-- CreateIndex
CREATE INDEX "weekly_checkin_prompt_userId_createdAt_idx" ON "weekly_checkin_prompt"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_checkin_prompt_userId_periodStart_key" ON "weekly_checkin_prompt"("userId", "periodStart");

-- AddForeignKey
ALTER TABLE "weekly_checkin_preference" ADD CONSTRAINT "weekly_checkin_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_checkin_prompt" ADD CONSTRAINT "weekly_checkin_prompt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_checkin_prompt" ADD CONSTRAINT "weekly_checkin_prompt_checkinId_fkey" FOREIGN KEY ("checkinId") REFERENCES "mood_checkin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_checkin_prompt" ADD CONSTRAINT "weekly_checkin_prompt_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "chat_thread"("id") ON DELETE SET NULL ON UPDATE CASCADE;
