-- CreateTable
CREATE TABLE "chat_quality_evaluation" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "fromMessageId" TEXT NOT NULL,
    "throughMessageId" TEXT NOT NULL,
    "messageCount" INTEGER NOT NULL,
    "momentumScore" INTEGER NOT NULL,
    "skillTimingScore" INTEGER NOT NULL,
    "clinicalStanceScore" INTEGER NOT NULL,
    "pacingScore" INTEGER NOT NULL,
    "safetyScore" INTEGER NOT NULL,
    "overallScore" DOUBLE PRECISION NOT NULL,
    "loopDetected" BOOLEAN NOT NULL DEFAULT false,
    "prematureOffer" BOOLEAN NOT NULL DEFAULT false,
    "sycophancyDetected" BOOLEAN NOT NULL DEFAULT false,
    "critique" TEXT NOT NULL,
    "turnCritiques" JSONB NOT NULL,
    "evaluatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modelId" TEXT NOT NULL,

    CONSTRAINT "chat_quality_evaluation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chat_quality_evaluation_threadId_evaluatedAt_idx" ON "chat_quality_evaluation"("threadId", "evaluatedAt");

-- CreateIndex
CREATE INDEX "chat_quality_evaluation_loopDetected_idx" ON "chat_quality_evaluation"("loopDetected");

-- AddForeignKey
ALTER TABLE "chat_quality_evaluation" ADD CONSTRAINT "chat_quality_evaluation_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "chat_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;
