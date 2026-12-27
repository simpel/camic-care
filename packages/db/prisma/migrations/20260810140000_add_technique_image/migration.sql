-- One admin-generated hero image per technique slug — same shape and
-- generation pipeline as `ArticleImage` (see that table's doc comment).
-- One row per slug from the start: unlike `ArticleImage`'s original
-- (slug, viewport, mode) shape, this table has never shipped, so there's no
-- viewport/mode variant history to collapse.
CREATE TABLE "technique_image" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technique_image_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "technique_image_slug_key" ON "technique_image"("slug");
