-- Correlates every LLM call and signal event belonging to one chat turn, and
-- records when the crisis backstop had to fire. See the models' doc comments
-- in schema.prisma. Additive and nullable throughout: existing rows keep
-- reading exactly as they did, they just have no turn to point at.
ALTER TABLE "llm_usage" ADD COLUMN "turnId" TEXT;
CREATE INDEX "llm_usage_turnId_idx" ON "llm_usage"("turnId");

ALTER TABLE "suggestion_signal_event" ADD COLUMN "turnId" TEXT;

ALTER TABLE "crisis_signal_event" ADD COLUMN "turnId" TEXT;
ALTER TABLE "crisis_signal_event" ADD COLUMN "complianceFailed" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "crisis_signal_event_complianceFailed_createdAt_idx" ON "crisis_signal_event"("complianceFailed", "createdAt");
