-- CreateTable
CREATE TABLE "intake_note_revision" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "changeReason" TEXT NOT NULL DEFAULT 'user_edit',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "intake_note_revision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "intake_note_revision_profileId_topic_createdAt_idx" ON "intake_note_revision"("profileId", "topic", "createdAt");

-- AddForeignKey
ALTER TABLE "intake_note_revision" ADD CONSTRAINT "intake_note_revision_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
