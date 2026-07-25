-- CreateEnum
CREATE TYPE "SessionInvitePatternKind" AS ENUM ('early_warning', 'tag_correlation');

-- CreateTable
CREATE TABLE "session_invite" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "kind" "SessionInvitePatternKind" NOT NULL,
    "sessionOpener" TEXT NOT NULL,
    "llmGenerated" BOOLEAN NOT NULL DEFAULT true,
    "sentAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_invite_preference" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_invite_preference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "session_invite_profileId_createdAt_idx" ON "session_invite"("profileId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "session_invite_profileId_periodStart_key" ON "session_invite"("profileId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "session_invite_preference_profileId_key" ON "session_invite_preference"("profileId");

-- AddForeignKey
ALTER TABLE "session_invite" ADD CONSTRAINT "session_invite_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_invite_preference" ADD CONSTRAINT "session_invite_preference_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
