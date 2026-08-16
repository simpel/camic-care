-- Semantic search for the technique catalog (replaces pg_trgm's purely
-- lexical matching, which cannot bridge paraphrase — e.g. a query for
-- "can't fall asleep, scrolling on my phone" shares no characters with a
-- differently-worded trigger example, even though both describe the same
-- underlying state). See packages/ai/src/technique-embedding.ts.
CREATE EXTENSION IF NOT EXISTS "vector";

-- No index: at 25 rows (and for a long while past that — pgvector's own
-- guidance is that approximate indexes like HNSW/IVFFlat only pay off at
-- corpora orders of magnitude larger than this catalog), a plain sequential
-- exact-KNN scan (`ORDER BY embedding <=> $1`) is both exact and fast, so
-- there is no index-tuning decision to make here.
ALTER TABLE "technique" ADD COLUMN "embedding" vector(1536);
ALTER TABLE "technique" ADD COLUMN "embeddingModel" TEXT;
ALTER TABLE "technique" ADD COLUMN "embeddingUpdatedAt" TIMESTAMP(3);
ALTER TABLE "technique" ADD COLUMN "embeddingSourceHash" TEXT;
