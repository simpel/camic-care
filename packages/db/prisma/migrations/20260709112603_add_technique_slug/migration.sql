-- AlterTable
ALTER TABLE "technique" ADD COLUMN "slug" TEXT;

-- Backfill slug from name for existing rows
UPDATE "technique"
SET "slug" = trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g'));

-- AlterTable
ALTER TABLE "technique" ALTER COLUMN "slug" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "technique_slug_key" ON "technique"("slug");
