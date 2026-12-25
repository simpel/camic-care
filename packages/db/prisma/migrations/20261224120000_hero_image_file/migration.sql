-- Hero image bytes move from Vercel Blob into Postgres. Existing images are
-- brought over by packages/db/scripts/import-blob-images.ts.
CREATE TABLE "hero_image_file" (
    "kind" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hero_image_file_pkey" PRIMARY KEY ("kind", "slug")
);
