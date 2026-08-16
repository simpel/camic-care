-- Compliance audit for the windowed technique/session suggestion signal
-- (packages/ai/src/chat/suggestion-signal.ts) — see the model's doc comment
-- in schema.prisma for what this is for.
CREATE TABLE "suggestion_signal_event" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "complied" BOOLEAN NOT NULL,
    "searchedButNoMatch" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suggestion_signal_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "suggestion_signal_event_profileId_createdAt_idx" ON "suggestion_signal_event"("profileId", "createdAt");
CREATE INDEX "suggestion_signal_event_complied_createdAt_idx" ON "suggestion_signal_event"("complied", "createdAt");

ALTER TABLE "suggestion_signal_event" ADD CONSTRAINT "suggestion_signal_event_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Assign the new "technique_suggestion" Feature to the existing extraction
-- preset (same bootstrap pattern the "topic_shift" Feature used in
-- 20260813130000_chat_message_topic_shift) so it's admin-editable via
-- /admin/models from day one rather than silently riding the default preset.
INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('technique_suggestion', 'model_preset_extraction_seed', CURRENT_TIMESTAMP);
