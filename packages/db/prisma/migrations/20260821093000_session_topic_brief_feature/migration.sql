-- Bootstraps the model assignment for the "session_topic_brief" feature added
-- alongside the session context brief (packages/ai/src/chat/topic-brief.ts).
--
-- Same pattern as "chat_eval"/"topic_shift"/"technique_suggestion" before it,
-- and it ships as a migration rather than only in prisma/seed/model-presets.ts
-- for a reason worth stating: an *unassigned* feature falls back to whichever
-- preset is `isDefault` (Conversation), so shipping the code without this row
-- would not have failed — it would have quietly run a structured extraction on
-- the conversational model, once per session start, until someone remembered
-- to run the seed script. Extraction is what every sibling feature uses.
--
-- ON CONFLICT because the seed script (create-if-missing) may already have
-- filled this row in on a developer database, and the two must not race.
INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('session_topic_brief', 'model_preset_extraction_seed', CURRENT_TIMESTAMP)
ON CONFLICT ("feature") DO NOTHING;
