-- Replaces the suggestion gate with a decision layer.
--
-- The gate asked one question — is this turn's cue proximity above a threshold
-- — and answered it with a hard cut on a continuous signal. That is why nothing
-- could be learned from it: the system never observed what happened below its
-- own bar, and the offers it did make were the only offers in the data, so no
-- outcome could be attributed to timing rather than to someone already reaching
-- for help. Proximity becomes one feature among several here; the only hard
-- gates left are safety and cost.
--
-- Ordering in this file matters. The two config rows are populated FROM the row
-- being dropped, so the copy happens before the DROP; and the adjustment table
-- is renamed rather than recreated, because its history is the record of what
-- was actually written to production.

-- ── Enums ────────────────────────────────────────────────────────────────────

CREATE TYPE "DecisionAction" AS ENUM ('none', 'offer_technique', 'offer_generic');

CREATE TYPE "UnavailableReason" AS ENUM (
    'session_thread', 'crisis', 'no_credits', 'duplicate_turn',
    'dosage_ceiling', 'cooldown', 'opted_out', 'policy_unavailable'
);

CREATE TYPE "RewardStatus" AS ENUM ('pending', 'mature', 'void');
CREATE TYPE "PolicyKind" AS ENUM ('fixed', 'thompson_linear');
CREATE TYPE "PolicyStatus" AS ENUM ('shadow', 'active', 'retired', 'reverted');
CREATE TYPE "StateFamily" AS ENUM ('vulnerability', 'opportunity');

-- ── Config: two rows out of one ──────────────────────────────────────────────
-- The split is along the line that matters. Retrieval quality is measurable
-- against 53 labelled cases and stays auto-tuned; safety and cost are decisions
-- with no numeric optimum and become migration-owned; preferences are learned
-- into a policy version rather than configured at all.

CREATE TABLE "retrieval_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "version" INTEGER NOT NULL DEFAULT 1,
    "minMatchSimilarity" DOUBLE PRECISION NOT NULL DEFAULT 0.3,
    "maxResults" INTEGER NOT NULL DEFAULT 10,
    "useUnreviewedCues" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "retrieval_config_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "policy_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "version" INTEGER NOT NULL DEFAULT 1,
    "propensityFloor" DOUBLE PRECISION NOT NULL DEFAULT 0.05,
    "propensityCeiling" DOUBLE PRECISION NOT NULL DEFAULT 0.95,
    "maxOffersPerDay" INTEGER NOT NULL DEFAULT 2,
    "minTurnsBetweenOffers" INTEGER NOT NULL DEFAULT 3,
    "dosageHalfLifeTurns" INTEGER NOT NULL DEFAULT 12,
    "reofferCooldownDays" INTEGER NOT NULL DEFAULT 7,
    "proactiveTierFloor" "ProactiveTier" NOT NULL DEFAULT 'freely',
    "featureSpecVersion" INTEGER NOT NULL DEFAULT 1,
    "rewardVersion" INTEGER NOT NULL DEFAULT 1,
    "learningEnabled" BOOLEAN NOT NULL DEFAULT false,
    "minTrainingRows" INTEGER NOT NULL DEFAULT 500,
    "promotionMarginStdErrs" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "policy_config_pkey" PRIMARY KEY ("id")
);

-- Carry the live values across rather than resetting to the schema defaults.
-- minMatchSimilarity in particular has been moved nightly by the calibration
-- job, so the seeded 0.3 is almost certainly not what is in force — and
-- silently reverting a tuned bar is a change to what people are shown.
INSERT INTO "retrieval_config" ("id", "version", "minMatchSimilarity", "maxResults", "useUnreviewedCues", "updatedAt", "updatedBy")
SELECT 'default', "version", "minMatchSimilarity", "maxResults", "useUnreviewedCues", CURRENT_TIMESTAMP, "updatedBy"
FROM "suggestion_policy" WHERE "id" = 'default'
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "policy_config" ("id", "reofferCooldownDays", "proactiveTierFloor", "updatedAt")
SELECT 'default', "reofferCooldownDays", "proactiveTierFloor", CURRENT_TIMESTAMP
FROM "suggestion_policy" WHERE "id" = 'default'
ON CONFLICT ("id") DO NOTHING;

-- Both rows exist even on a database that never had the gate (a fresh preview
-- branch replays this file from empty, so the SELECTs above find nothing).
INSERT INTO "retrieval_config" ("id", "updatedAt") VALUES ('default', CURRENT_TIMESTAMP)
    ON CONFLICT ("id") DO NOTHING;
INSERT INTO "policy_config" ("id", "updatedAt") VALUES ('default', CURRENT_TIMESTAMP)
    ON CONFLICT ("id") DO NOTHING;

-- ── Policy versions ──────────────────────────────────────────────────────────

CREATE TABLE "policy_version" (
    "id" TEXT NOT NULL,
    "kind" "PolicyKind" NOT NULL,
    "featureSpecVersion" INTEGER NOT NULL,
    "rewardVersion" INTEGER NOT NULL,
    "params" JSONB NOT NULL,
    "trainedFrom" TIMESTAMP(3),
    "trainedTo" TIMESTAMP(3),
    "trainedRows" INTEGER NOT NULL DEFAULT 0,
    "opeEstimate" DOUBLE PRECISION,
    "opeStdErr" DOUBLE PRECISION,
    "opeEstimator" TEXT,
    "status" "PolicyStatus" NOT NULL DEFAULT 'shadow',
    "activatedAt" TIMESTAMP(3),
    "retiredAt" TIMESTAMP(3),
    "notes" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "policy_version_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "policy_version_status_createdAt_idx" ON "policy_version"("status", "createdAt");

-- The starting policy, so the first request after a deploy has something to
-- decide with. Deliberately an uninformative prior rather than a
-- reconstruction of the gate's behaviour: reproducing the thresholds we are
-- replacing would bias the first fortnight of data toward confirming them.
-- What keeps it safe is the daily budget and the tier floor, not the prior.
INSERT INTO "policy_version" ("id", "kind", "featureSpecVersion", "rewardVersion", "params", "status", "activatedAt", "notes", "createdAt")
VALUES (
    'policy_version_uninformative_seed',
    'fixed',
    1,
    1,
    '{"weights":{}}'::jsonb,
    'active',
    CURRENT_TIMESTAMP,
    'Uninformative prior. Every arm is scored equally, so action selection is near-balanced and shaped only by the hard guardrails — the standard cold start for a bandit, and what makes the first weeks of data informative rather than a confirmation of the thresholds this replaced. Superseded by the first trained version that clears promotion.',
    CURRENT_TIMESTAMP
) ON CONFLICT ("id") DO NOTHING;

-- ── Decision points ─────────────────────────────────────────────────────────

CREATE TABLE "decision_point" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "turnId" TEXT NOT NULL,
    "available" BOOLEAN NOT NULL,
    "unavailableReason" "UnavailableReason",
    "featureSpecVersion" INTEGER NOT NULL,
    "state" JSONB,
    "topScore" DOUBLE PRECISION,
    "candidateCount" INTEGER NOT NULL DEFAULT 0,
    "action" "DecisionAction" NOT NULL,
    "techniqueId" TEXT,
    "propensity" DOUBLE PRECISION,
    "propensities" JSONB,
    "explored" BOOLEAN NOT NULL DEFAULT false,
    "policyVersionId" TEXT,
    "vetoed" BOOLEAN NOT NULL DEFAULT false,
    "vetoReason" TEXT,
    "rewardStatus" "RewardStatus" NOT NULL DEFAULT 'pending',
    "reward" DOUBLE PRECISION,
    "rewardVersion" INTEGER,
    "rewardComponents" JSONB,
    "maturedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "decision_point_pkey" PRIMARY KEY ("id")
);

-- One turn, one decision. A retried turn writing a second row would put two
-- actions and two propensities against one outcome.
CREATE UNIQUE INDEX "decision_point_turnId_key" ON "decision_point"("turnId");
CREATE INDEX "decision_point_profileId_createdAt_idx" ON "decision_point"("profileId", "createdAt");
-- The reward-accrual cron's only query: pending rows past their window.
CREATE INDEX "decision_point_rewardStatus_createdAt_idx" ON "decision_point"("rewardStatus", "createdAt");
CREATE INDEX "decision_point_policyVersionId_createdAt_idx" ON "decision_point"("policyVersionId", "createdAt");
CREATE INDEX "decision_point_threadId_createdAt_idx" ON "decision_point"("threadId", "createdAt");
CREATE INDEX "decision_point_available_createdAt_idx" ON "decision_point"("available", "createdAt");

ALTER TABLE "decision_point" ADD CONSTRAINT "decision_point_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "decision_point" ADD CONSTRAINT "decision_point_threadId_fkey"
    FOREIGN KEY ("threadId") REFERENCES "chat_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "decision_point" ADD CONSTRAINT "decision_point_techniqueId_fkey"
    FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "decision_point" ADD CONSTRAINT "decision_point_policyVersionId_fkey"
    FOREIGN KEY ("policyVersionId") REFERENCES "policy_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- An available decision has an action chosen with a known probability; an
-- unavailable one has neither, and says why. Enforced here because the pair is
-- what every estimator downstream divides by.
ALTER TABLE "decision_point" ADD CONSTRAINT "decision_point_availability_shape"
    CHECK (
        ("available" AND "unavailableReason" IS NULL AND "propensity" IS NOT NULL)
        OR (NOT "available" AND "unavailableReason" IS NOT NULL AND "propensity" IS NULL)
    );

-- A propensity is a probability, and never 0 or 1: an arm that cannot occur
-- cannot be corrected for, which is how a system becomes certain of something
-- because it stopped looking.
ALTER TABLE "decision_point" ADD CONSTRAINT "decision_point_propensity_range"
    CHECK ("propensity" IS NULL OR ("propensity" > 0 AND "propensity" < 1));

-- A technique offer names its technique. So does a vetoed decision: the
-- appropriateness check runs after the draw (that is what keeps it cheap —
-- nothing is paid for on a turn the policy was never going to offer on), so
-- when it blocks, the delivered action is `none` while `techniqueId` still
-- names the arm that was blocked. Without that, a veto would be indistinguish-
-- able from the policy simply choosing silence, and the check's own precision
-- would be unmeasurable.
ALTER TABLE "decision_point" ADD CONSTRAINT "decision_point_technique_matches_action"
    CHECK (("action" = 'offer_technique' AND "techniqueId" IS NOT NULL)
        OR ("action" <> 'offer_technique' AND ("techniqueId" IS NULL OR "vetoed")));

-- ── The action set ──────────────────────────────────────────────────────────

CREATE TABLE "decision_candidate" (
    "decisionPointId" TEXT NOT NULL,
    "techniqueId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "matchedCueId" TEXT,
    "features" JSONB NOT NULL,
    "wasChosen" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "decision_candidate_pkey" PRIMARY KEY ("decisionPointId", "techniqueId")
);

CREATE INDEX "decision_candidate_techniqueId_idx" ON "decision_candidate"("techniqueId");
CREATE INDEX "decision_candidate_matchedCueId_idx" ON "decision_candidate"("matchedCueId");

ALTER TABLE "decision_candidate" ADD CONSTRAINT "decision_candidate_decisionPointId_fkey"
    FOREIGN KEY ("decisionPointId") REFERENCES "decision_point"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "decision_candidate" ADD CONSTRAINT "decision_candidate_techniqueId_fkey"
    FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "decision_candidate" ADD CONSTRAINT "decision_candidate_matchedCueId_fkey"
    FOREIGN KEY ("matchedCueId") REFERENCES "technique_cue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── Delivered offers ────────────────────────────────────────────────────────

CREATE TABLE "intervention_offer" (
    "id" TEXT NOT NULL,
    "decisionPointId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "outcome" "OfferOutcome" NOT NULL DEFAULT 'pending',
    "respondedAt" TIMESTAMP(3),
    "startedThreadId" TEXT,
    "queryEmbedding" vector(1536),
    "deliveryTextEmbedding" vector(1536),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "intervention_offer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "intervention_offer_decisionPointId_key" ON "intervention_offer"("decisionPointId");
CREATE INDEX "intervention_offer_profileId_createdAt_idx" ON "intervention_offer"("profileId", "createdAt");
CREATE INDEX "intervention_offer_outcome_createdAt_idx" ON "intervention_offer"("outcome", "createdAt");
CREATE INDEX "intervention_offer_createdAt_idx" ON "intervention_offer"("createdAt");

ALTER TABLE "intervention_offer" ADD CONSTRAINT "intervention_offer_decisionPointId_fkey"
    FOREIGN KEY ("decisionPointId") REFERENCES "decision_point"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "intervention_offer" ADD CONSTRAINT "intervention_offer_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Cues gain a state family ────────────────────────────────────────────────
-- Every existing cue describes something being wrong, which is exactly the
-- limitation this column exists to lift: the techniques that belong to settled
-- moments were unreachable unprompted because nothing in the index spoke for
-- them. Backfilling to 'vulnerability' is therefore accurate, not a default.

ALTER TABLE "technique_cue" ADD COLUMN "stateFamily" "StateFamily" NOT NULL DEFAULT 'vulnerability';
CREATE INDEX "technique_cue_stateFamily_idx" ON "technique_cue"("stateFamily");

-- ── The retrieval eval loses the gate's half ────────────────────────────────

ALTER TABLE "retrieval_eval_run" RENAME COLUMN "policyVersion" TO "configVersion";
ALTER TABLE "retrieval_eval_run" DROP COLUMN "minProximity";
ALTER TABLE "retrieval_eval_run" DROP COLUMN "gateViolations";
ALTER TABLE "retrieval_eval_run" DROP COLUMN "gateSweep";

ALTER TABLE "retrieval_case_result" RENAME COLUMN "bestProximity" TO "unfilteredTopScore";
ALTER TABLE "retrieval_case_result" DROP COLUMN "gateViolation";

-- ── The adjustment audit trail is renamed, not recreated ────────────────────
-- Its rows are the record of every threshold actually written to production,
-- including the ones the guardrails held back. Recreating the table would
-- discard exactly the history that makes the next threshold decision
-- reviewable.

ALTER TABLE "suggestion_policy_adjustment" RENAME TO "retrieval_config_adjustment";
ALTER TABLE "retrieval_config_adjustment" RENAME COLUMN "policyVersionBefore" TO "configVersionBefore";
ALTER TABLE "retrieval_config_adjustment" RENAME COLUMN "policyVersionAfter" TO "configVersionAfter";

ALTER INDEX "suggestion_policy_adjustment_pkey" RENAME TO "retrieval_config_adjustment_pkey";
ALTER INDEX "suggestion_policy_adjustment_createdAt_idx" RENAME TO "retrieval_config_adjustment_createdAt_idx";
ALTER INDEX "suggestion_policy_adjustment_applied_createdAt_idx" RENAME TO "retrieval_config_adjustment_applied_createdAt_idx";
ALTER TABLE "retrieval_config_adjustment" RENAME CONSTRAINT "suggestion_policy_adjustment_runId_fkey" TO "retrieval_config_adjustment_runId_fkey";

-- The rows that tuned the bar that no longer exists would otherwise read as
-- history of the surviving one. Deleted rather than relabelled: they were
-- decisions about a different quantity.
DELETE FROM "retrieval_config_adjustment" WHERE "field" = 'minProximity';

-- ── The gate's own tables ───────────────────────────────────────────────────
-- Nothing is migrated out of these. The gate telemetry has no propensities and
-- no rewards, so there is no policy it could train and no estimate it could
-- support; and the offers it recorded were only ever made on turns the gate
-- liked, which is the selection bias the new table exists to remove. Keeping
-- them would preserve the shape of the question we stopped asking.

DROP TABLE "technique_offer_candidate";
DROP TABLE "technique_offer";
DROP TABLE "suggestion_gate_event";
DROP TABLE "suggestion_policy";

-- ── The appropriateness check's model assignment ────────────────────────────
-- Replaces `technique_suggestion`, whose feature is gone with the gate's
-- window-level classifier. Assigned to the existing extraction preset so it is
-- admin-editable from day one — same bootstrap pattern as
-- `technique_cue_draft` in 20260822100000.
DELETE FROM "feature_model_assignment" WHERE "feature" = 'technique_suggestion';
INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('intervention_veto', 'model_preset_extraction_seed', CURRENT_TIMESTAMP)
    ON CONFLICT ("feature") DO NOTHING;
