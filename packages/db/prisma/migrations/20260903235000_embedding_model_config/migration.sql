-- Which model the cue index is built with, moved out of a code constant.
--
-- The value is checked against an allowlist in `@repo/ai/embedding-models`
-- rather than by a CHECK constraint here, and that is deliberate: the
-- constraint that matters is "produces exactly 1536 dimensions", which is a
-- property of the model rather than of its name. A list of ids in SQL would
-- have to be kept in step with the list the application validates against, and
-- the copy that drifted would be the one nothing exercises.
--
-- The default is the constant this replaces, so a deploy changes nothing:
-- `cueEmbeddingSourceHash` folds the model id into every cue's hash, so any
-- change to this column marks the whole index stale on its own and
-- `embedStaleCues` heals it.
ALTER TABLE "retrieval_config"
    ADD COLUMN "embeddingModelId" TEXT NOT NULL DEFAULT 'openai/text-embedding-3-small';
