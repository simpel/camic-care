-- Technique retrieval rebuild: cues as the embedded unit, matching facets,
-- and offers as a first-class record. See the model doc comments in
-- schema.prisma for the reasoning behind each piece, and
-- docs/decisions/technique-offer-privacy.md for why technique_offer takes a
-- different privacy posture than the technique_search_event it replaces.
--
-- No backwards compatibility and no backfill of retrieval state: there is no
-- production data, and every technique row is rewritten by seedTechniques on
-- the next run anyway (upsert on name). What this file *does* have to survive
-- is `prisma migrate deploy` running against a database that already holds 26
-- technique rows, before any seed — hence the add-default-then-drop-default
-- dance on the new NOT NULL facet columns.

-- ── Enums ────────────────────────────────────────────────────────────────────

CREATE TYPE "ProactiveTier" AS ENUM ('freely', 'with_context', 'on_request_only');
CREATE TYPE "TechniqueEffort" AS ENUM ('micro', 'short', 'structured', 'course');
CREATE TYPE "TechniqueModality" AS ENUM ('body', 'thought', 'behavior', 'values', 'relational', 'narrative');
CREATE TYPE "TechniqueRequirement" AS ENUM ('privacy', 'writing', 'multi_step_focus', 'physical_movement', 'quiet_space');
CREATE TYPE "CueKind" AS ENUM ('utterance', 'somatic', 'behavior', 'situation', 'indication', 'summary');
CREATE TYPE "CueOrigin" AS ENUM ('seed_authored', 'llm_drafted', 'admin_authored', 'projected');
CREATE TYPE "RelationKind" AS ENUM ('escalates_to', 'de_escalates_to', 'alternative_to', 'follows', 'prerequisite_of');
CREATE TYPE "OfferOutcome" AS ENUM ('pending', 'started', 'started_generic', 'dismissed', 'ignored');

-- ── technique: drop retrieval state, add facets ───────────────────────────────

-- triggerExamples becomes technique_cue rows; the four embedding columns move
-- to technique_cue, one vector per cue instead of one centroid per technique.
ALTER TABLE "technique" DROP COLUMN "triggerExamples";
ALTER TABLE "technique" DROP COLUMN "embedding";
ALTER TABLE "technique" DROP COLUMN "embeddingModel";
ALTER TABLE "technique" DROP COLUMN "embeddingUpdatedAt";
ALTER TABLE "technique" DROP COLUMN "embeddingSourceHash";

ALTER TABLE "technique" ADD COLUMN "differentiator" TEXT;
ALTER TABLE "technique" ADD COLUMN "intensityMin" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "technique" ADD COLUMN "intensityMax" INTEGER NOT NULL DEFAULT 10;
-- NOT NULL, matching the enum-array DDL Prisma emits for a scalar list with a
-- default (cf. mood_checkin.tags in 20260723205400). Getting this wrong shows
-- up later as phantom drift in someone else's `migrate dev`.
ALTER TABLE "technique" ADD COLUMN "requires" "TechniqueRequirement"[] NOT NULL DEFAULT ARRAY[]::"TechniqueRequirement"[];

-- These four are NOT NULL with no schema-level default, so they need a
-- transient default to get past the existing rows, then the default dropped so
-- the database matches schema.prisma. The transient values deliberately fail
-- closed: `on_request_only` means a row that somehow never gets seeded facets
-- is excluded from proactive offers rather than silently eligible for them.
ALTER TABLE "technique" ADD COLUMN "durationMinutesMin" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "technique" ADD COLUMN "durationMinutesMax" INTEGER NOT NULL DEFAULT 15;
ALTER TABLE "technique" ADD COLUMN "modality" "TechniqueModality" NOT NULL DEFAULT 'thought';
ALTER TABLE "technique" ADD COLUMN "effort" "TechniqueEffort" NOT NULL DEFAULT 'short';
ALTER TABLE "technique" ADD COLUMN "proactiveTier" "ProactiveTier" NOT NULL DEFAULT 'on_request_only';

ALTER TABLE "technique" ALTER COLUMN "durationMinutesMin" DROP DEFAULT;
ALTER TABLE "technique" ALTER COLUMN "durationMinutesMax" DROP DEFAULT;
ALTER TABLE "technique" ALTER COLUMN "modality" DROP DEFAULT;
ALTER TABLE "technique" ALTER COLUMN "effort" DROP DEFAULT;
ALTER TABLE "technique" ALTER COLUMN "proactiveTier" DROP DEFAULT;

CREATE INDEX "technique_proactiveTier_idx" ON "technique"("proactiveTier");

-- ── technique_cue ────────────────────────────────────────────────────────────

CREATE TABLE "technique_cue" (
    "id" TEXT NOT NULL,
    "techniqueId" TEXT NOT NULL,
    "kind" "CueKind" NOT NULL,
    "text" TEXT NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "origin" "CueOrigin" NOT NULL,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "embedding" vector(1536),
    "embeddingModel" TEXT,
    "embeddingUpdatedAt" TIMESTAMP(3),
    "embeddingSourceHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technique_cue_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "technique_cue_techniqueId_idx" ON "technique_cue"("techniqueId");
CREATE INDEX "technique_cue_reviewedAt_idx" ON "technique_cue"("reviewedAt");

ALTER TABLE "technique_cue" ADD CONSTRAINT "technique_cue_techniqueId_fkey"
    FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- No approximate vector index (HNSW/IVFFlat): ~26 techniques x ~15 cues is a
-- few hundred vectors, where a sequential exact-KNN scan is both exact and
-- faster than any approximate structure. Same reasoning the technique-level
-- vector shipped with in 20260816120000; revisit around 100k cues.

-- ── technique_relation ───────────────────────────────────────────────────────

CREATE TABLE "technique_relation" (
    "fromId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "kind" "RelationKind" NOT NULL,
    "note" TEXT,

    CONSTRAINT "technique_relation_pkey" PRIMARY KEY ("fromId", "toId", "kind")
);

CREATE INDEX "technique_relation_toId_idx" ON "technique_relation"("toId");

ALTER TABLE "technique_relation" ADD CONSTRAINT "technique_relation_fromId_fkey"
    FOREIGN KEY ("fromId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "technique_relation" ADD CONSTRAINT "technique_relation_toId_fkey"
    FOREIGN KEY ("toId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── technique_offer / technique_offer_candidate ───────────────────────────────

CREATE TABLE "technique_offer" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "turnId" TEXT,
    "topicBoundaryAt" TIMESTAMP(3),
    "proactive" BOOLEAN NOT NULL,
    "filters" JSONB,
    "queryEmbedding" vector(1536),
    "topScore" DOUBLE PRECISION,
    "candidateCount" INTEGER NOT NULL DEFAULT 0,
    "outcome" "OfferOutcome" NOT NULL DEFAULT 'pending',
    "startedThreadId" TEXT,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "technique_offer_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "technique_offer_profileId_createdAt_idx" ON "technique_offer"("profileId", "createdAt");
CREATE INDEX "technique_offer_outcome_createdAt_idx" ON "technique_offer"("outcome", "createdAt");
CREATE INDEX "technique_offer_createdAt_idx" ON "technique_offer"("createdAt");

ALTER TABLE "technique_offer" ADD CONSTRAINT "technique_offer_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "technique_offer_candidate" (
    "offerId" TEXT NOT NULL,
    "techniqueId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "matchedCueId" TEXT,
    "wasChosen" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "technique_offer_candidate_pkey" PRIMARY KEY ("offerId", "techniqueId")
);

CREATE INDEX "technique_offer_candidate_techniqueId_idx" ON "technique_offer_candidate"("techniqueId");
CREATE INDEX "technique_offer_candidate_matchedCueId_idx" ON "technique_offer_candidate"("matchedCueId");

ALTER TABLE "technique_offer_candidate" ADD CONSTRAINT "technique_offer_candidate_offerId_fkey"
    FOREIGN KEY ("offerId") REFERENCES "technique_offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "technique_offer_candidate" ADD CONSTRAINT "technique_offer_candidate_techniqueId_fkey"
    FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- SET NULL, not CASCADE: deleting a cue that the offer history proved was bad
-- must not destroy the history that proved it.
ALTER TABLE "technique_offer_candidate" ADD CONSTRAINT "technique_offer_candidate_matchedCueId_fkey"
    FOREIGN KEY ("matchedCueId") REFERENCES "technique_cue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── suggestion_gate_event (replaces suggestion_signal_event) ──────────────────

CREATE TABLE "suggestion_gate_event" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "turnId" TEXT,
    "persistence" DOUBLE PRECISION NOT NULL,
    "diversity" INTEGER NOT NULL,
    "qualifyingTurns" INTEGER NOT NULL,
    "windowTurns" INTEGER NOT NULL,
    "policyVersion" INTEGER NOT NULL,
    "classifierRan" BOOLEAN NOT NULL,
    "classifierVerdict" BOOLEAN,
    "suppressedReason" TEXT,
    "complied" BOOLEAN NOT NULL,
    "searchedButNoMatch" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suggestion_gate_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "suggestion_gate_event_profileId_createdAt_idx" ON "suggestion_gate_event"("profileId", "createdAt");
CREATE INDEX "suggestion_gate_event_complied_createdAt_idx" ON "suggestion_gate_event"("complied", "createdAt");
CREATE INDEX "suggestion_gate_event_policyVersion_createdAt_idx" ON "suggestion_gate_event"("policyVersion", "createdAt");

ALTER TABLE "suggestion_gate_event" ADD CONSTRAINT "suggestion_gate_event_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- suggestion_signal_event's rows carried no gate snapshot and no policy
-- version, so they cannot answer any of the questions the new table exists for.
-- Dropped rather than migrated into partial rows that would dilute every
-- aggregate computed over it.
DROP TABLE "suggestion_signal_event";

-- One writer, zero readers, and no query text — nothing recoverable is lost,
-- and technique_offer is a strict superset of what it recorded.
DROP TABLE "technique_search_event";

-- ── suggestion_policy ────────────────────────────────────────────────────────

CREATE TABLE "suggestion_policy" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "version" INTEGER NOT NULL DEFAULT 1,
    "minPersistence" DOUBLE PRECISION NOT NULL DEFAULT 0.3,
    "minQualifyingTurns" INTEGER NOT NULL DEFAULT 1,
    "minDiversity" INTEGER NOT NULL DEFAULT 1,
    "minMatchSimilarity" DOUBLE PRECISION NOT NULL DEFAULT 0.3,
    "maxResults" INTEGER NOT NULL DEFAULT 10,
    "maxOffersPerWindow" INTEGER NOT NULL DEFAULT 1,
    "reofferCooldownDays" INTEGER NOT NULL DEFAULT 7,
    "proactiveTierFloor" "ProactiveTier" NOT NULL DEFAULT 'freely',
    "useUnreviewedCues" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "suggestion_policy_pkey" PRIMARY KEY ("id")
);

-- Seeded here rather than only in seedSuggestionPolicy so the gate has a policy
-- to read on the very first request after a deploy, before any seed has run.
-- ON CONFLICT DO NOTHING keeps this create-if-missing: an admin's tuning is
-- more current than these defaults and must never be overwritten by a redeploy.
INSERT INTO "suggestion_policy" ("id", "updatedAt") VALUES ('default', CURRENT_TIMESTAMP)
    ON CONFLICT ("id") DO NOTHING;

-- ── technique_cue_draft Feature ───────────────────────────────────────────────

-- The one-off cue-drafting script (packages/ai/scripts/draft-cues.ts) is
-- open-ended generation, so it goes through run-llm.ts's metered wrapper rather
-- than claiming technique-embedding.ts's bounded-lookup exception. Assigned to
-- the existing extraction preset so it's admin-editable from day one — same
-- bootstrap pattern as technique_suggestion in 20260816123000.
INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('technique_cue_draft', 'model_preset_extraction_seed', CURRENT_TIMESTAMP)
    ON CONFLICT ("feature") DO NOTHING;
