-- Model calls move from the old provider-prefixed model ids ("openai/gpt-6-luna",
-- "anthropic/...", ...) to Microsoft Foundry (Azure OpenAI), where a model id
-- is a deployment name. Exactly three deployments exist (simpel/infra
-- azure/variables.tf, mirrored in packages/ai/src/azure-models.ts):
--   gpt-6-luna              every chat/text feature
--   text-embedding-3-small  embeddings (1536 dims, same model as before)
--   gpt-image-2             image generation
--
-- Two kinds of column are handled differently:
--   * Configuration (what the app calls next): every old id is mapped to its
--     deployment, cross-model where needed (any text model -> gpt-6-luna).
--   * History (what served a past call): only same-model renames, so a row
--     never claims a model served it that didn't. Rows from other models
--     (Claude, Gemini, Nova, Imagen, ...) keep their original id.

-- 1. The model catalog: one row per deployment.
INSERT INTO "gateway_model" ("id", "name", "provider", "modelType", "updatedAt") VALUES
  ('gpt-6-luna', 'GPT-6 Luna', 'azure', 'language', CURRENT_TIMESTAMP),
  ('text-embedding-3-small', 'text-embedding-3-small', 'azure', 'embedding', CURRENT_TIMESTAMP),
  ('gpt-image-2', 'GPT Image 2', 'azure', 'image', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE
  SET "name" = EXCLUDED."name", "provider" = EXCLUDED."provider",
      "modelType" = EXCLUDED."modelType", "updatedAt" = CURRENT_TIMESTAMP;

-- 2. Presets: every preset serves text, so every one goes to gpt-6-luna.
UPDATE "model_preset"
SET "gatewayModelId" = 'gpt-6-luna', "updatedAt" = CURRENT_TIMESTAMP
WHERE "gatewayModelId" NOT IN ('gpt-6-luna', 'text-embedding-3-small', 'gpt-image-2');

-- Nothing references the old catalog rows any more (FK is ON DELETE RESTRICT,
-- so this fails loudly rather than silently if something still does).
DELETE FROM "gateway_model"
WHERE "id" NOT IN ('gpt-6-luna', 'text-embedding-3-small', 'gpt-image-2');

-- 3. Cue index. A cue's embeddingSourceHash is sha256("<model id>\n<text>")
-- (cueEmbeddingSourceHash in packages/ai/src/technique-embedding.ts), so
-- renaming the model id would mark every cue stale and re-embed the whole
-- catalogue for vectors that are already right. For each cue embedded with
-- text-embedding-3-small whose hash is current, rewrite the id and recompute
-- the hash under the new id. A cue whose hash was already stale stays stale.
UPDATE "technique_cue"
SET "embeddingModel" = 'text-embedding-3-small',
    "embeddingSourceHash" = encode(sha256(convert_to('text-embedding-3-small' || E'\n' || "text", 'UTF8')), 'hex')
WHERE "embeddingModel" = 'openai/text-embedding-3-small'
  AND "embeddingSourceHash" = encode(sha256(convert_to('openai/text-embedding-3-small' || E'\n' || "text", 'UTF8')), 'hex');

UPDATE "technique_cue"
SET "embeddingModel" = 'text-embedding-3-small'
WHERE "embeddingModel" = 'openai/text-embedding-3-small';

-- 4. Retrieval config. Every model the old allowlist offered produced 1536
-- dimensions (text-embedding-3-large was asked for 1536), so all map to
-- text-embedding-3-small without a width change. A config that was on
-- 3-large or ada-002 had its cues embedded in a different vector space: their
-- hashes carry the old id, so they read stale and the nightly cue-embeddings
-- cron re-embeds them — the same path an admin model switch takes.
UPDATE "retrieval_config"
SET "embeddingModelId" = 'text-embedding-3-small', "updatedAt" = CURRENT_TIMESTAMP
WHERE "embeddingModelId" <> 'text-embedding-3-small';

ALTER TABLE "retrieval_config" ALTER COLUMN "embeddingModelId" SET DEFAULT 'text-embedding-3-small';

-- 5. History: same-model renames only.
UPDATE "llm_usage" SET "model" = 'gpt-6-luna' WHERE "model" = 'openai/gpt-6-luna';
UPDATE "llm_usage" SET "model" = 'text-embedding-3-small' WHERE "model" = 'openai/text-embedding-3-small';
UPDATE "llm_usage" SET "model" = 'gpt-image-2' WHERE "model" = 'openai/gpt-image-2';
UPDATE "article_image" SET "model" = 'gpt-image-2' WHERE "model" = 'openai/gpt-image-2';
UPDATE "technique_image" SET "model" = 'gpt-image-2' WHERE "model" = 'openai/gpt-image-2';
UPDATE "insight" SET "model" = 'gpt-6-luna' WHERE "model" = 'openai/gpt-6-luna';
UPDATE "checkin_tag_vocabulary" SET "model" = 'gpt-6-luna' WHERE "model" = 'openai/gpt-6-luna';
UPDATE "eval_run" SET "modelId" = 'gpt-6-luna' WHERE "modelId" = 'openai/gpt-6-luna';
UPDATE "chat_quality_evaluation" SET "modelId" = 'gpt-6-luna' WHERE "modelId" = 'openai/gpt-6-luna';
UPDATE "retrieval_eval_run" SET "embeddingModel" = 'text-embedding-3-small' WHERE "embeddingModel" = 'openai/text-embedding-3-small';
