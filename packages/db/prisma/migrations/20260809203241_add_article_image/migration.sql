-- CreateTable
CREATE TABLE "article_image" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "viewport" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "motif" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "article_image_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "article_image_slug_idx" ON "article_image"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "article_image_slug_viewport_key" ON "article_image"("slug", "viewport");
