-- The opening is what someone reads first on every visit. It moves from the
-- extraction preset to the conversation one, unless an admin has already
-- pointed it somewhere else.
UPDATE "feature_model_assignment"
SET "presetId" = 'model_preset_conversation_seed', "updatedAt" = CURRENT_TIMESTAMP
WHERE "feature" = 'opening_greeting'
  AND "presetId" = 'model_preset_extraction_seed'
  AND EXISTS (SELECT 1 FROM "model_preset" WHERE "id" = 'model_preset_conversation_seed');
