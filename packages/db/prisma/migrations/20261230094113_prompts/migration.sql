-- AlterTable
ALTER TABLE "eval_run" ADD COLUMN     "draftId" TEXT;

-- CreateTable
CREATE TABLE "prompt_version" (
    "id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "rules" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "codeVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "prompt_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_prompt" (
    "prompt" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,

    CONSTRAINT "live_prompt_pkey" PRIMARY KEY ("prompt")
);

-- CreateIndex
CREATE INDEX "prompt_version_prompt_createdAt_idx" ON "prompt_version"("prompt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "live_prompt_versionId_key" ON "live_prompt"("versionId");

-- AddForeignKey
ALTER TABLE "eval_run" ADD CONSTRAINT "eval_run_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "prompt_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_prompt" ADD CONSTRAINT "live_prompt_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "prompt_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;
