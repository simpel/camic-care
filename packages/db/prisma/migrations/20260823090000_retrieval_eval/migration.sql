-- Persistence for the retrieval eval (evals/src/retrieval/). Its own tables
-- rather than a discriminator on eval_run: that suite's results are
-- `{ replyText, toolNames, passed }` per turn, this one's are a ranked slug list
-- scored by metrics that only mean anything aggregated across cases. See the
-- model doc comments in schema.prisma.

CREATE TABLE "retrieval_eval_run" (
    "id" TEXT NOT NULL,
    "embeddingModel" TEXT NOT NULL,
    "minMatchSimilarity" DOUBLE PRECISION NOT NULL,
    "policyVersion" INTEGER NOT NULL,
    "totalCases" INTEGER NOT NULL,
    "recallAt1" DOUBLE PRECISION NOT NULL,
    "recallAt5" DOUBLE PRECISION NOT NULL,
    "mrr" DOUBLE PRECISION NOT NULL,
    "meanTopScore" DOUBLE PRECISION,
    "tierViolations" INTEGER NOT NULL,
    "durationViolations" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "retrieval_eval_run_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "retrieval_eval_run_startedAt_idx" ON "retrieval_eval_run"("startedAt");

CREATE TABLE "retrieval_case_result" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "register" TEXT NOT NULL,
    "utterance" TEXT NOT NULL,
    "acceptable" TEXT[],
    "returnedSlugs" TEXT[],
    "firstAcceptableRank" INTEGER,
    "topScore" DOUBLE PRECISION,
    "tierViolation" BOOLEAN NOT NULL DEFAULT false,
    "durationViolation" BOOLEAN NOT NULL DEFAULT false,
    "passed" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retrieval_case_result_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "retrieval_case_result_runId_idx" ON "retrieval_case_result"("runId");
CREATE INDEX "retrieval_case_result_caseId_idx" ON "retrieval_case_result"("caseId");

ALTER TABLE "retrieval_case_result" ADD CONSTRAINT "retrieval_case_result_runId_fkey"
    FOREIGN KEY ("runId") REFERENCES "retrieval_eval_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;
