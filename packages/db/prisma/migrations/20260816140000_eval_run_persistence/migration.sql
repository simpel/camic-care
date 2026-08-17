-- Persists chat-guardrails eval harness runs (evals/) so they're reviewable
-- from /admin/evals instead of only ever printed to a CLI's stdout — see
-- EvalRun/EvalCaseResult's doc comments in schema.prisma.
CREATE TABLE "eval_run" (
    "id" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "totalCases" INTEGER NOT NULL,
    "passedCases" INTEGER NOT NULL,
    "failedCases" INTEGER NOT NULL,
    "erroredCases" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "eval_run_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "eval_case_result" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "replyText" TEXT NOT NULL,
    "toolNames" TEXT[],
    "assertions" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eval_case_result_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "eval_run_startedAt_idx" ON "eval_run"("startedAt");
CREATE INDEX "eval_case_result_runId_idx" ON "eval_case_result"("runId");
CREATE INDEX "eval_case_result_caseId_idx" ON "eval_case_result"("caseId");

ALTER TABLE "eval_case_result" ADD CONSTRAINT "eval_case_result_runId_fkey"
    FOREIGN KEY ("runId") REFERENCES "eval_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;
