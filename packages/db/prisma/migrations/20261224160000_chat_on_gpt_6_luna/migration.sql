-- OpenAI retired the GPT-5 models on 2026-12-11. What is left of them on the
-- Gateway is served by Azure, whose content filter rejects messages disclosing
-- suicidal thoughts. Moves every preset still on one to GPT-6 Luna.
INSERT INTO "gateway_model" ("id", "name", "provider", "updatedAt")
VALUES ('openai/gpt-6-luna', 'GPT-6 Luna', 'openai', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

UPDATE "model_preset"
SET "gatewayModelId" = 'openai/gpt-6-luna', "updatedAt" = CURRENT_TIMESTAMP
WHERE "gatewayModelId" IN ('openai/gpt-5', 'openai/gpt-5-mini', 'openai/gpt-5-nano');

-- The appropriateness check is safety-gated but was seeded onto the extraction
-- preset, which isn't on the allowlist. Leaves an admin's own choice alone.
UPDATE "feature_model_assignment"
SET "presetId" = chat."presetId", "updatedAt" = CURRENT_TIMESTAMP
FROM (SELECT "presetId" FROM "feature_model_assignment" WHERE "feature" = 'chat') AS chat
WHERE "feature" = 'intervention_veto'
  AND "feature_model_assignment"."presetId" = 'model_preset_extraction_seed';
