-- The generator no longer takes an admin free-text motif — the invented
-- object's form now comes entirely from the article's own property words
-- (see packages/ai/src/admin-image.ts). `prompt` still stores the fully
-- resolved prompt for audit/regeneration, so nothing is lost.
ALTER TABLE "article_image" DROP COLUMN "motif";
