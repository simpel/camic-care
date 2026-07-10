-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateFunction
-- array_to_string() is only STABLE (collation-dependent), not IMMUTABLE, so
-- Postgres refuses it directly in an index expression. Wrap it: we don't
-- need collation-aware behavior for trigram indexing, just concatenation.
CREATE FUNCTION "technique_trigger_examples_to_text"(text[]) RETURNS text AS $$
  SELECT array_to_string($1, ' ')
$$ LANGUAGE sql IMMUTABLE PARALLEL SAFE;

-- CreateIndex
-- Trigram index over the trigger example phrases so techniques_search can
-- fuzzy-match a client situation against them without full-text infra.
CREATE INDEX "technique_trigger_examples_trgm_idx" ON "technique" USING gin (technique_trigger_examples_to_text("triggerExamples") gin_trgm_ops);
