-- DropIndex
DROP INDEX "article_image_slug_viewport_key";

-- AlterTable
ALTER TABLE "article_image" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'light';

-- CreateIndex
CREATE UNIQUE INDEX "article_image_slug_viewport_mode_key" ON "article_image"("slug", "viewport", "mode");
