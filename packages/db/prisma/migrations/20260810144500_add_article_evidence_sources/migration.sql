-- AlterTable
ALTER TABLE "article" ADD COLUMN "evidence_sources" text[] NOT NULL DEFAULT '{}';
