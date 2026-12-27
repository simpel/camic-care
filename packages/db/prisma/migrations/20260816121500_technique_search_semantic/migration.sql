-- searchTechniques (packages/db/src/queries/techniques.ts) now matches on
-- Technique.embedding (vector similarity, see the previous migration)
-- instead of pg_trgm similarity() — the trigram index and its wrapper
-- function have no remaining callers. Left in place: the pg_trgm extension
-- itself (harmless to leave installed, and a low-cost thing to keep around
-- if something else ever wants fuzzy text matching).
DROP INDEX IF EXISTS "technique_trigger_examples_trgm_idx";
DROP FUNCTION IF EXISTS "technique_trigger_examples_to_text"(text[]);

-- Zero-result/low-confidence search logging (see the model's doc comment in
-- schema.prisma) — no query text, no profileId, purely a content-gap signal.
CREATE TABLE "technique_search_event" (
    "id" TEXT NOT NULL,
    "hadResults" BOOLEAN NOT NULL,
    "topScore" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "technique_search_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "technique_search_event_hadResults_createdAt_idx" ON "technique_search_event"("hadResults", "createdAt");
