-- CreateTable: snapshot of the AI Gateway's model catalog, refreshed by the
-- sync-model-catalog cron (sibling to, not merged with, reconcile-model-rates
-- — see the Prisma model's doc comment). Upsert-in-place, no history.
CREATE TABLE "gateway_model" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "provider" TEXT NOT NULL,
    "modelType" TEXT,
    "pricingInputUsdPerToken" DOUBLE PRECISION,
    "pricingOutputUsdPerToken" DOUBLE PRECISION,
    "pricingCachedInputUsdPerToken" DOUBLE PRECISION,
    "pricingCacheCreationUsdPerToken" DOUBLE PRECISION,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gateway_model_pkey" PRIMARY KEY ("id")
);

-- CreateTable: an admin-configured markup on one catalog model. Real modeled
-- cost x (1 + marginPercent/100) = credits charged.
CREATE TABLE "model_preset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gatewayModelId" TEXT NOT NULL,
    "marginPercent" DOUBLE PRECISION NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "model_preset_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "model_preset_gatewayModelId_fkey" FOREIGN KEY ("gatewayModelId") REFERENCES "gateway_model"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "model_preset_gatewayModelId_idx" ON "model_preset"("gatewayModelId");

-- Enforces "at most one default preset". Partial index — schema.prisma's DSL
-- can't express a WHERE clause on @@unique, so this lives here only; see the
-- Prisma model's doc comment. The "at least one default must always exist"
-- half of the invariant is an application-level guard instead (the default
-- preset can never be deleted).
CREATE UNIQUE INDEX "model_preset_is_default_key" ON "model_preset"("isDefault") WHERE "isDefault" = true;

-- CreateTable: sparse Feature -> ModelPreset map. A Feature with no row here
-- resolves to whichever preset has isDefault = true.
CREATE TABLE "feature_model_assignment" (
    "feature" TEXT NOT NULL,
    "presetId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feature_model_assignment_pkey" PRIMARY KEY ("feature"),
    CONSTRAINT "feature_model_assignment_presetId_fkey" FOREIGN KEY ("presetId") REFERENCES "model_preset"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "feature_model_assignment_presetId_idx" ON "feature_model_assignment"("presetId");

-- AlterTable: audit snapshot of which preset (and its margin at the time)
-- served each call. Both nullable — pre-migration rows carry neither.
ALTER TABLE "llm_usage" ADD COLUMN "modelPresetId" TEXT;
ALTER TABLE "llm_usage" ADD COLUMN "marginPercentAtCall" DOUBLE PRECISION;
ALTER TABLE "llm_usage" ADD CONSTRAINT "llm_usage_modelPresetId_fkey" FOREIGN KEY ("modelPresetId") REFERENCES "model_preset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "llm_usage_modelPresetId_idx" ON "llm_usage"("modelPresetId");

-- Seed: translate today's FEATURE_TIERS/TIER_MODELS 1:1 so the preset system
-- ships with equivalent model routing on day one (NOT equivalent credit
-- cost — see below). GatewayModel rows are hand-inserted rather than synced
-- live, to avoid a network call during deploy; pricing fields stay null
-- until the first real catalog sync overwrites them.
INSERT INTO "gateway_model" ("id", "name", "provider", "updatedAt") VALUES
    ('amazon/nova-micro', 'Nova Micro', 'amazon', CURRENT_TIMESTAMP),
    ('openai/gpt-5-mini', 'GPT-5 Mini', 'openai', CURRENT_TIMESTAMP);

-- Deliberate pricing impact: seeding both presets at 100% margin doubles
-- credits charged per call versus today's zero-margin CREDIT_ESTIMATES the
-- moment this ships — an explicit, acknowledged business decision (issue
-- #160), not a preserve-current-behavior migration.
INSERT INTO "model_preset" ("id", "name", "gatewayModelId", "marginPercent", "isDefault", "updatedAt") VALUES
    ('model_preset_extraction_seed', 'Extraction', 'amazon/nova-micro', 100, false, CURRENT_TIMESTAMP),
    ('model_preset_conversation_seed', 'Conversation', 'openai/gpt-5-mini', 100, true, CURRENT_TIMESTAMP);

INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('chat', 'model_preset_conversation_seed', CURRENT_TIMESTAMP),
    ('insight_themes', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('insight_effectiveness', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('insight_patterns', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('report', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('summary', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('session_invite', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('checkin_tags', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('opening_greeting', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('formulation', 'model_preset_extraction_seed', CURRENT_TIMESTAMP),
    ('intake_extraction', 'model_preset_extraction_seed', CURRENT_TIMESTAMP);
