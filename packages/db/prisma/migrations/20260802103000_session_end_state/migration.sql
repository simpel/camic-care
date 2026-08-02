-- Session end-state mechanics (#117).

-- 1. technique.completionCriteria: optional author-written definition of
--    what "done" looks like for this technique's exercise. Nullable with no
--    backfill on purpose — an absent value means "let the model judge from
--    the technique's prompt/description", which is the default behaviour.
ALTER TABLE "technique" ADD COLUMN "completionCriteria" TEXT;

-- 2. chat_thread.outcomeSummary: the session's own wrap-up, written once
--    when status flips to 'completed'. Nullable — main threads never have
--    one, and a manually ended session may have nothing recorded.
ALTER TABLE "chat_thread" ADD COLUMN "outcomeSummary" TEXT;
