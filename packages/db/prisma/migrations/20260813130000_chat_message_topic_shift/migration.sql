-- AlterTable: marks the one message that opens a new topic in a thread
-- (topic-shift detection, see packages/ai/src/chat/topic-shift.ts and
-- packages/ai/src/chat/execute.ts). The current topic's window is derived
-- as "everything since the latest row with this true" rather than a
-- separate stored boundary timestamp on ChatThread, since a boundary has to
-- name *which message* started the topic.
ALTER TABLE "chat_message" ADD COLUMN "topicShift" BOOLEAN NOT NULL DEFAULT false;

-- The existing [threadId, createdAt] index isn't selective enough once a
-- long-lived main thread accumulates thousands of rows with only a handful
-- ever marked true — this index backs getCurrentTopicBoundary's
-- findFirst({ topicShift: true }, orderBy: createdAt desc) directly.
CREATE INDEX "chat_message_threadId_topicShift_createdAt_idx" ON "chat_message"("threadId", "topicShift", "createdAt");

-- Assign the new "topic_shift" Feature to the existing extraction preset
-- (same as summary/session_invite/session_title/etc.) so it's admin-editable
-- via /admin/models from day one, rather than silently riding the default
-- preset until someone notices it's unassigned.
INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('topic_shift', 'model_preset_extraction_seed', CURRENT_TIMESTAMP);
