-- AlterTable
ALTER TABLE "invite_code" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "admin_digest_log" (
    "id" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "emailSentAt" TIMESTAMP(3),
    "totalUsers" INTEGER NOT NULL,
    "activeSubscriptions" INTEGER NOT NULL,
    "mrrCents" INTEGER NOT NULL,

    CONSTRAINT "admin_digest_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_digest_log_windowEnd_idx" ON "admin_digest_log"("windowEnd");
