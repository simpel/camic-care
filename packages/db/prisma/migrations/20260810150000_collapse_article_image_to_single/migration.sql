-- Collapse ArticleImage from one row per (slug, viewport, mode) to one row
-- per slug — the generator no longer varies the image by viewport or
-- light/dark mode; every surface renders the same one image for a slug.
-- Keep, per slug, the desktop/light row if one exists (it was already the
-- OG/hero slot every reader pointed at), else whichever row was updated
-- most recently, and drop the rest before collapsing the unique constraint
-- down to slug alone.
DELETE FROM "article_image"
WHERE "id" NOT IN (
    SELECT DISTINCT ON ("slug") "id"
    FROM "article_image"
    ORDER BY "slug",
        (CASE WHEN "viewport" = 'desktop' AND "mode" = 'light' THEN 0 ELSE 1 END) ASC,
        "updatedAt" DESC,
        "id" ASC
);

-- DropIndex
DROP INDEX "article_image_slug_viewport_mode_key";

-- DropIndex
DROP INDEX "article_image_slug_idx";

-- AlterTable
ALTER TABLE "article_image" DROP COLUMN "viewport";
ALTER TABLE "article_image" DROP COLUMN "mode";

-- CreateIndex
CREATE UNIQUE INDEX "article_image_slug_key" ON "article_image"("slug");
