-- Rename category -> area (public-facing therapeutic area, replaces the
-- unrouted Category concept — see Area doc comment in schema.prisma).
-- Guarded with IF EXISTS / conditional checks throughout: this migration
-- was hand-applied against one environment before the constraint/index
-- names in it were corrected, so it must be safe to re-run against a
-- database in either the old ("category") or partially-renamed state.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'category' AND relkind = 'r')
     AND NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = 'area' AND relkind = 'r') THEN
    ALTER TABLE "category" RENAME TO "area";
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'category_pkey') THEN
    ALTER TABLE "area" RENAME CONSTRAINT "category_pkey" TO "area_pkey";
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'category_name_key' AND relkind = 'i') THEN
    ALTER INDEX "category_name_key" RENAME TO "area_name_key";
  END IF;
END $$;

-- New editorial fields
ALTER TABLE "area" ADD COLUMN IF NOT EXISTS "slug" TEXT;
ALTER TABLE "area" ADD COLUMN IF NOT EXISTS "heroBody" TEXT;
ALTER TABLE "area" ADD COLUMN IF NOT EXISTS "icon" TEXT;

-- Backfill slug for the known seeded areas
UPDATE "area" SET "slug" = 'anxiety' WHERE "name" = 'Anxiety';
UPDATE "area" SET "slug" = 'depression' WHERE "name" = 'Depression';
UPDATE "area" SET "slug" = 'stress-relaxation' WHERE "name" = 'Stress & Relaxation';
UPDATE "area" SET "slug" = 'trauma-grounding' WHERE "name" = 'Trauma & Grounding';
UPDATE "area" SET "slug" = 'emotion-regulation' WHERE "name" = 'Emotion Regulation';
UPDATE "area" SET "slug" = 'distress-tolerance' WHERE "name" = 'Distress Tolerance';
UPDATE "area" SET "slug" = 'self-criticism-shame' WHERE "name" = 'Self-Criticism & Shame';

-- Fallback for any area row the seed hasn't named above yet
UPDATE "area" SET "slug" = lower(regexp_replace(regexp_replace("name", '[^a-zA-Z0-9\s-]', '', 'g'), '\s+', '-', 'g'))
WHERE "slug" IS NULL;

-- heroBody real editorial copy ships via the schools-and-areas seed upsert;
-- this only satisfies NOT NULL for rows that exist before that seed reruns.
UPDATE "area" SET "heroBody" = "description" WHERE "heroBody" IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'area' AND column_name = 'slug' AND is_nullable = 'YES'
  ) THEN
    ALTER TABLE "area" ALTER COLUMN "slug" SET NOT NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'area' AND column_name = 'heroBody' AND is_nullable = 'YES'
  ) THEN
    ALTER TABLE "area" ALTER COLUMN "heroBody" SET NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'area_slug_key') THEN
    ALTER TABLE "area" ADD CONSTRAINT "area_slug_key" UNIQUE ("slug");
  END IF;
END $$;

-- Rename technique.categoryId -> areaId
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'technique' AND column_name = 'categoryId'
  ) THEN
    ALTER TABLE "technique" RENAME COLUMN "categoryId" TO "areaId";
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'technique_categoryId_fkey') THEN
    ALTER TABLE "technique" RENAME CONSTRAINT "technique_categoryId_fkey" TO "technique_areaId_fkey";
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'technique_categoryId_idx' AND relkind = 'i') THEN
    ALTER INDEX "technique_categoryId_idx" RENAME TO "technique_areaId_idx";
  END IF;
END $$;
