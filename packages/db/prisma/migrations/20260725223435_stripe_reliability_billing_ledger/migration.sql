-- AlterTable
ALTER TABLE "llm_usage" ADD COLUMN     "reportAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reportError" TEXT,
ADD COLUMN     "unreportableAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "stripe_webhook_event" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "completedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "subscription" ADD COLUMN     "stripeCreatedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "llm_usage_reportedToStripeAt_unreportableAt_createdAt_idx" ON "llm_usage"("reportedToStripeAt", "unreportableAt", "createdAt");

-- CreateIndex
CREATE INDEX "stripe_webhook_event_completedAt_idx" ON "stripe_webhook_event"("completedAt");

-- CreateIndex
CREATE INDEX "stripe_webhook_event_processedAt_idx" ON "stripe_webhook_event"("processedAt");
