-- AlterTable: gates the lazy title-regeneration pass to run at most once
-- per session thread (see refineSessionThreadTitle in packages/db/src/
-- queries/sessions.ts). Existing rows default to false, i.e. still eligible
-- for the placeholder title to be regenerated once they cross the message
-- threshold.
ALTER TABLE "chat_thread" ADD COLUMN "titleRefined" BOOLEAN NOT NULL DEFAULT false;

-- Assign the new "session_title" Feature to the existing extraction preset
-- (same as summary/session_invite/etc.) so it's admin-editable via
-- /admin/models from day one, rather than silently riding the default
-- preset until someone notices it's unassigned.
INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('session_title', 'model_preset_extraction_seed', CURRENT_TIMESTAMP);
