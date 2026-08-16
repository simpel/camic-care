-- "chat_eval" is not a real product surface — it's what the chat-guardrails
-- eval harness (evals/) resolves its model through (executeChatTurn's
-- optional `feature` override, packages/ai/src/chat/execute.ts), so an
-- admin can pick/compare which model the harness runs against from
-- /admin/models without ever touching the "chat" preset real users are
-- served from. Defaults to the same preset as "chat" (same bootstrap
-- pattern as "topic_shift"/"technique_suggestion" in prior migrations) so
-- out of the box it evaluates the same model live chat uses.
INSERT INTO "feature_model_assignment" ("feature", "presetId", "updatedAt") VALUES
    ('chat_eval', 'model_preset_conversation_seed', CURRENT_TIMESTAMP);
