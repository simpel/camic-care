-- CreateTable
CREATE TABLE "free_paid_tier" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "free_paid_tier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "free_paid_tier_userId_key" ON "free_paid_tier"("userId");

-- AddForeignKey
ALTER TABLE "free_paid_tier" ADD CONSTRAINT "free_paid_tier_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
