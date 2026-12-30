-- CreateEnum
CREATE TYPE "AiOutcome" AS ENUM ('used', 'brokeRules', 'stopped', 'tooSlow', 'failed');

-- CreateTable
CREATE TABLE "ai_call" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prompt" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "outcome" "AiOutcome" NOT NULL,
    "ms" INTEGER NOT NULL,
    "inputTokens" INTEGER,
    "cachedTokens" INTEGER,
    "outputTokens" INTEGER,

    CONSTRAINT "ai_call_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_call_at_idx" ON "ai_call"("at");
