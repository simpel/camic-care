-- AlterTable
ALTER TABLE "billing_account" ADD COLUMN     "overageCapCents" INTEGER;

-- CreateTable
CREATE TABLE "usage_alert" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "kind" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "usage_alert_profileId_sentAt_idx" ON "usage_alert"("profileId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "usage_alert_profileId_periodStart_kind_key" ON "usage_alert"("profileId", "periodStart", "kind");

-- AddForeignKey
ALTER TABLE "usage_alert" ADD CONSTRAINT "usage_alert_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
