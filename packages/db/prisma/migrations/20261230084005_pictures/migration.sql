-- CreateEnum
CREATE TYPE "PictureKind" AS ENUM ('thing', 'scene');

-- AlterTable
ALTER TABLE "goal" ADD COLUMN     "picturedAt" TIMESTAMP(3),
ADD COLUMN     "thing" TEXT;

-- AlterTable
ALTER TABLE "moment" ADD COLUMN     "picturedAt" TIMESTAMP(3),
ADD COLUMN     "scene" TEXT,
ADD COLUMN     "thing" TEXT;

-- CreateTable
CREATE TABLE "picture" (
    "id" TEXT NOT NULL,
    "kind" "PictureKind" NOT NULL,
    "name" TEXT NOT NULL,
    "image" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "picture_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "picture_createdAt_idx" ON "picture"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "picture_kind_name_key" ON "picture"("kind", "name");
