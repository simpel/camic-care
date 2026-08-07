-- CreateTable
CREATE TABLE "feedback" (
    "id" TEXT NOT NULL,
    "profileId" TEXT,
    "content" TEXT NOT NULL,
    "url" TEXT,
    "userAgent" TEXT,
    "screenSize" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_preference" (
    "profileId" TEXT NOT NULL,
    "shareData" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_preference_pkey" PRIMARY KEY ("profileId")
);

-- CreateIndex
CREATE INDEX "feedback_profileId_idx" ON "feedback"("profileId");

-- CreateIndex
CREATE INDEX "session_invite_profileId_idx" ON "session_invite"("profileId");

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_preference" ADD CONSTRAINT "feedback_preference_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
