-- AlterTable
ALTER TABLE "session_invite" ADD COLUMN "techniqueId" TEXT;

-- CreateIndex
CREATE INDEX "session_invite_techniqueId_idx" ON "session_invite"("techniqueId");

-- AddForeignKey
ALTER TABLE "session_invite" ADD CONSTRAINT "session_invite_techniqueId_fkey" FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE SET NULL ON UPDATE CASCADE;
