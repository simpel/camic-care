-- CreateTable: current authoritative per-model pricing rate, calibrated by
-- the reconciliation cron against real AI Gateway spend (Phase 6,
-- docs/plans/credit-metering-hardening.md). No FK to any other table — it's
-- keyed on the "provider/model" string @repo/ai already uses everywhere
-- else (LlmUsage.model, MODEL_PRICES's keys).
CREATE TABLE "model_rate" (
    "id" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input" DOUBLE PRECISION NOT NULL,
    "cachedInput" DOUBLE PRECISION,
    "output" DOUBLE PRECISION NOT NULL,
    "calibrationFactor" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "lastAppliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "model_rate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "model_rate_model_key" ON "model_rate"("model");

-- CreateTable: append-only audit trail of every reconciliation attempt for a
-- model, applied or not. Deliberately no FK to "model_rate" — see the
-- Prisma model's doc comment: the two are decoupled on purpose, and the
-- first-ever adjustment for a model can exist before any "model_rate" row
-- does (an out-of-band drift that was recorded but never applied).
CREATE TABLE "model_rate_adjustment" (
    "id" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "sampleSize" INTEGER NOT NULL,
    "observedFactor" DOUBLE PRECISION NOT NULL,
    "fromInput" DOUBLE PRECISION,
    "fromCachedInput" DOUBLE PRECISION,
    "fromOutput" DOUBLE PRECISION,
    "toInput" DOUBLE PRECISION NOT NULL,
    "toCachedInput" DOUBLE PRECISION,
    "toOutput" DOUBLE PRECISION NOT NULL,
    "applied" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_rate_adjustment_pkey" PRIMARY KEY ("id")
);

-- Read by model (recent history for one model) and to page across every
-- model's most recent runs.
CREATE INDEX "model_rate_adjustment_model_createdAt_idx" ON "model_rate_adjustment"("model", "createdAt");
