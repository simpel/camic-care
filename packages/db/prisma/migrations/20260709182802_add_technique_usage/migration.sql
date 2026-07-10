-- CreateTable
CREATE TABLE "technique_usage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "techniqueId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "technique_usage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "technique_usage_userId_idx" ON "technique_usage"("userId");

-- CreateIndex
CREATE INDEX "technique_usage_techniqueId_idx" ON "technique_usage"("techniqueId");

-- AddForeignKey
ALTER TABLE "technique_usage" ADD CONSTRAINT "technique_usage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technique_usage" ADD CONSTRAINT "technique_usage_techniqueId_fkey" FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;
