-- CreateTable
CREATE TABLE "credit_pack" (
    "id" TEXT NOT NULL,
    "stripePriceId" TEXT NOT NULL,
    "stripeProductId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "unitAmountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_pack_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_pack_stripePriceId_key" ON "credit_pack"("stripePriceId");

-- CreateTable
CREATE TABLE "credit_pack_purchase" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "stripeCheckoutSessionId" TEXT NOT NULL,
    "creditPackId" TEXT,
    "milliCredits" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_pack_purchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_pack_purchase_stripeCheckoutSessionId_key" ON "credit_pack_purchase"("stripeCheckoutSessionId");

-- CreateIndex
CREATE INDEX "credit_pack_purchase_profileId_createdAt_idx" ON "credit_pack_purchase"("profileId", "createdAt");

-- AddForeignKey
ALTER TABLE "credit_pack_purchase" ADD CONSTRAINT "credit_pack_purchase_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
