-- AlterTable
ALTER TABLE "ai_call" ADD COLUMN     "evalRunId" TEXT;

-- CreateTable
CREATE TABLE "eval_run" (
    "id" TEXT NOT NULL,
    "set" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "cases" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "eval_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eval_result" (
    "runId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "passed" BOOLEAN,
    "got" TEXT NOT NULL,

    CONSTRAINT "eval_result_pkey" PRIMARY KEY ("runId","caseId")
);

-- CreateIndex
CREATE INDEX "eval_run_set_startedAt_idx" ON "eval_run"("set", "startedAt");

-- CreateIndex
CREATE INDEX "ai_call_evalRunId_idx" ON "ai_call"("evalRunId");

-- AddForeignKey
ALTER TABLE "ai_call" ADD CONSTRAINT "ai_call_evalRunId_fkey" FOREIGN KEY ("evalRunId") REFERENCES "eval_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eval_result" ADD CONSTRAINT "eval_result_runId_fkey" FOREIGN KEY ("runId") REFERENCES "eval_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;
