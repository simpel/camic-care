-- Audit trail for the nightly /api/cron/retrieval-calibration job, which is the
-- only code in the product that writes SuggestionPolicy unattended.
--
-- A row is written for every decision the job reaches, applied or not. That is
-- the point of the table rather than an implementation detail: the two bars it
-- tunes are advanced settings, and "the sweep recommended 0.42, the guardrails
-- held it at 0.31" or "declined — this run had a tier violation" is exactly as
-- important to be able to read back as "changed". Columns on suggestion_policy
-- could not hold a held-back recommendation at all; it has no current state.
--
-- recommendedValue is stored alongside toValue on purpose. recommendedValue is
-- what the eval's sweep said before anything clamped it; toValue is what the job
-- was willing to write after the band and the per-run step limit. The gap
-- between the two is how a human sees the guardrails doing their job — and a
-- large, same-signed gap several nights running is the signal that the band
-- itself needs a human decision.
--
-- runId is nullable with ON DELETE SET NULL, not CASCADE: pruning old eval runs
-- must never erase the record of a threshold that was actually written to
-- production.

CREATE TABLE "suggestion_policy_adjustment" (
    "id" TEXT NOT NULL,
    "runId" TEXT,
    "field" TEXT NOT NULL,
    "fromValue" DOUBLE PRECISION NOT NULL,
    "toValue" DOUBLE PRECISION NOT NULL,
    "recommendedValue" DOUBLE PRECISION NOT NULL,
    "applied" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "policyVersionBefore" INTEGER NOT NULL,
    "policyVersionAfter" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suggestion_policy_adjustment_pkey" PRIMARY KEY ("id")
);

-- Newest-first history, and the review query this exists to serve: "what did the
-- job hold back, most recent first".
CREATE INDEX "suggestion_policy_adjustment_createdAt_idx" ON "suggestion_policy_adjustment"("createdAt");
CREATE INDEX "suggestion_policy_adjustment_applied_createdAt_idx" ON "suggestion_policy_adjustment"("applied", "createdAt");

ALTER TABLE "suggestion_policy_adjustment" ADD CONSTRAINT "suggestion_policy_adjustment_runId_fkey"
    FOREIGN KEY ("runId") REFERENCES "retrieval_eval_run"("id") ON DELETE SET NULL ON UPDATE CASCADE;
