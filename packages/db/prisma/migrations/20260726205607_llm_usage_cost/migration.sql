-- AlterTable
ALTER TABLE "llm_usage" ADD COLUMN     "cachedInputTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "costMicroUsd" INTEGER,
ADD COLUMN     "reasoningTokens" INTEGER NOT NULL DEFAULT 0;

-- Backfill (hand-added to Prisma's generated DDL, per the data-backfill
-- workflow in packages/db/CLAUDE.md): price the history of the two models this
-- app has actually run, using the same list rates MODEL_PRICES carries in
-- packages/ai/src/model-pricing.ts. A price is USD per 1M tokens and a
-- micro-USD is a millionth of a dollar, so tokens x rate is already the cost.
--
-- Rows on any other model keep a NULL cost: unknown, deliberately not zero,
-- which would read downstream as "this usage was free". No cache-read discount
-- applies here — cachedInputTokens is 0 for every pre-existing row.
UPDATE "llm_usage"
SET "costMicroUsd" = ROUND("inputTokens" * 0.035 + "outputTokens" * 0.14)::int
WHERE "model" = 'amazon/nova-micro';

UPDATE "llm_usage"
SET "costMicroUsd" = ROUND("inputTokens" * 0.05 + "outputTokens" * 0.4)::int
WHERE "model" = 'openai/gpt-5-nano';
