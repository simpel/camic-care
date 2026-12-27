-- CreateTable
CREATE TABLE "exercise" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "defaultConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technique_exercise" (
    "id" TEXT NOT NULL,
    "techniqueId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "technique_exercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exercise_submission" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "exerciseId" TEXT NOT NULL,
    "threadId" TEXT,
    "data" JSONB NOT NULL,
    "summary" TEXT,
    "distressDrop" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exercise_submission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exercise_slug_key" ON "exercise"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "exercise_name_key" ON "exercise"("name");

-- CreateIndex
CREATE INDEX "technique_exercise_techniqueId_idx" ON "technique_exercise"("techniqueId");

-- CreateIndex
CREATE INDEX "technique_exercise_exerciseId_idx" ON "technique_exercise"("exerciseId");

-- CreateIndex
CREATE UNIQUE INDEX "technique_exercise_techniqueId_exerciseId_key" ON "technique_exercise"("techniqueId", "exerciseId");

-- CreateIndex
CREATE INDEX "exercise_submission_profileId_idx" ON "exercise_submission"("profileId");

-- CreateIndex
CREATE INDEX "exercise_submission_exerciseId_idx" ON "exercise_submission"("exerciseId");

-- CreateIndex
CREATE INDEX "exercise_submission_threadId_idx" ON "exercise_submission"("threadId");

-- AddForeignKey
ALTER TABLE "technique_exercise" ADD CONSTRAINT "technique_exercise_techniqueId_fkey" FOREIGN KEY ("techniqueId") REFERENCES "technique"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technique_exercise" ADD CONSTRAINT "technique_exercise_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "exercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_submission" ADD CONSTRAINT "exercise_submission_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_submission" ADD CONSTRAINT "exercise_submission_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "exercise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_submission" ADD CONSTRAINT "exercise_submission_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "chat_thread"("id") ON DELETE SET NULL ON UPDATE CASCADE;
