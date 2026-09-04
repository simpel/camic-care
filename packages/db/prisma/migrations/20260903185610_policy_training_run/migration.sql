-- CreateTable
CREATE TABLE "policy_training_run" (
    "id" TEXT NOT NULL,
    "featureSpecVersion" INTEGER NOT NULL,
    "rewardVersion" INTEGER NOT NULL,
    "rowsConsidered" INTEGER NOT NULL DEFAULT 0,
    "rowsUsed" INTEGER NOT NULL DEFAULT 0,
    "rowsSkipped" INTEGER NOT NULL DEFAULT 0,
    "clusters" INTEGER NOT NULL DEFAULT 0,
    "candidatePolicyVersionId" TEXT,
    "activePolicyVersionId" TEXT,
    "candidateEstimate" DOUBLE PRECISION,
    "candidateStdErr" DOUBLE PRECISION,
    "activeEstimate" DOUBLE PRECISION,
    "activeStdErr" DOUBLE PRECISION,
    "differenceEstimate" DOUBLE PRECISION,
    "differenceStdErr" DOUBLE PRECISION,
    "marginStdErrs" DOUBLE PRECISION,
    "learningEnabled" BOOLEAN NOT NULL DEFAULT false,
    "promoted" BOOLEAN NOT NULL DEFAULT false,
    "blockingReason" TEXT,
    "diagnostics" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "policy_training_run_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "policy_training_run_startedAt_idx" ON "policy_training_run"("startedAt");

-- AddForeignKey
ALTER TABLE "policy_training_run" ADD CONSTRAINT "policy_training_run_candidatePolicyVersionId_fkey" FOREIGN KEY ("candidatePolicyVersionId") REFERENCES "policy_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "policy_training_run" ADD CONSTRAINT "policy_training_run_activePolicyVersionId_fkey" FOREIGN KEY ("activePolicyVersionId") REFERENCES "policy_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A promotion has to carry its own justification.
--
-- Two things this stops, both of which would leave the record unreadable
-- rather than merely untidy. A promoted run with no candidate names no policy
-- that went into service, so nothing can be traced back to the evidence that
-- put it there. A promoted run with no margin cannot be re-judged against a
-- `promotionMarginStdErrs` that has since moved, which is the whole reason
-- that number is stored rather than recomputed. And promoting while the
-- learner was switched off is not a state to record: it is a bug in the rule,
-- and the database is the last place that can still say so.
ALTER TABLE "policy_training_run"
  ADD CONSTRAINT "policy_training_run_promotion_justified"
  CHECK (
    "promoted" = false
    OR (
      "candidatePolicyVersionId" IS NOT NULL
      AND "marginStdErrs" IS NOT NULL
      AND "learningEnabled" = true
    )
  );

-- Every run that promoted nothing says why, in prose.
--
-- The reason a policy has not moved in three weeks is the primary thing this
-- table exists to answer, and "no row explains it" is the failure mode the
-- table was built to prevent. Enforced here rather than trusted to the caller
-- because there are several ways out of the training path and each one would
-- have to remember.
ALTER TABLE "policy_training_run"
  ADD CONSTRAINT "policy_training_run_non_promotion_explained"
  CHECK ("promoted" = true OR "blockingReason" IS NOT NULL);

-- At most one policy in service, enforced rather than assumed.
--
-- `activatePolicyVersion` and `revertToPreviousPolicy` both retire the current
-- version before activating the next, inside one transaction, so this has
-- never been violated by the code that exists. It is here because the code
-- that exists is not the only code there will be: two active versions makes
-- `getActivePolicy` pick one by `activatedAt` and serve it silently, which
-- reads as normal and attributes decisions to a version that was not deciding
-- them. A verification script writing a second `active` row by hand is how
-- that turned from a hypothetical into something that had already happened.
--
-- A partial unique index rather than a constraint, since only the `active` rows
-- are constrained — `retired` and `shadow` are unbounded, and must be. Prisma
-- cannot express this in `schema.prisma` (it also cannot express the CHECK
-- constraints above) and ignores it on diff, so it lives here only.
--
-- One consequence worth knowing before editing either function: the retire
-- must precede the activate. Reversing them trips this index in the middle of
-- the transaction.
CREATE UNIQUE INDEX "policy_version_one_active"
  ON "policy_version" ((status))
  WHERE "status" = 'active';
