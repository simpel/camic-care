import "server-only";
import { createHash } from "node:crypto";
import { gateway } from "@ai-sdk/gateway";
import { embed } from "ai";
import { prisma } from "@repo/db";

/**
 * Semantic search over the technique catalog — replaces pg_trgm's purely
 * lexical similarity (see `@repo/db`'s `searchTechniques`), which cannot
 * bridge paraphrase: a query like "can't fall asleep, scrolling on my
 * phone" shares almost no characters with a differently-worded trigger
 * example, even when both describe the same underlying state. Embeddings
 * match on meaning instead of character overlap.
 *
 * Deliberately **not** routed through `run-llm.ts`, the same sanctioned
 * exception as `admin-image-generate.ts`'s `generateHeroImage`: this is
 * admin/content-curation work over a few dozen catalog rows, not a
 * user-facing paid feature — there's no `Profile` to charge per call, and
 * embedding a technique's own copy isn't something a user's credit balance
 * should ever be debited for. See packages/ai/CLAUDE.md.
 */

export const TECHNIQUE_EMBEDDING_MODEL_ID = "openai/text-embedding-3-small";
export const TECHNIQUE_EMBEDDING_DIMENSIONS = 1536;

/** List prices this model is billed at (USD per 1M tokens) — informational
 * only, the same "record what it cost" spirit as generateHeroImage's
 * per-image cost, not a rate anything is metered against. */
const EMBEDDING_COST_USD_PER_1M_TOKENS = 0.02;

export type EmbeddableTechnique = {
  name: string;
  description: string;
  triggerExamples: readonly string[];
};

/** The exact text an embedding is computed from — name + description +
 * trigger examples, the same fields `searchTechniques` used to run trigram
 * similarity against. Keep this in sync with whatever `embedTechnique`
 * hashes, since the hash is what gates recomputation on save. */
export function techniqueEmbeddingText(technique: EmbeddableTechnique): string {
  return [technique.name, technique.description, ...technique.triggerExamples].join("\n");
}

/** Fingerprint of the text embedding was computed from — same convention as
 * `Insight.fingerprint`/`Profile.formulationStale`: an admin save only needs
 * to recompute the embedding when the source text actually changed. */
export function techniqueEmbeddingSourceHash(technique: EmbeddableTechnique): string {
  return createHash("sha256").update(techniqueEmbeddingText(technique)).digest("hex");
}

/** Formats a raw embedding vector as the `'[0.1,0.2,...]'` literal pgvector
 * expects in a `$queryRaw`/`$executeRaw` call — Prisma has no native vector
 * scalar (the column is declared `Unsupported("vector(1536)")`), so every
 * read and write of it goes through raw SQL. */
export function toVectorLiteral(embedding: readonly number[]): string {
  return `[${embedding.join(",")}]`;
}

/**
 * Embeds one arbitrary piece of text (a technique's composed copy, or a
 * user's live search query) against the same model, so catalog rows and
 * queries land in the same vector space. Records an `LlmUsage` row purely
 * for cost visibility (mirrors `generateHeroImage`) — never metered against
 * a `Profile`'s credit balance, since neither a content edit nor a search
 * tool call is a paid-tier spend.
 */
export async function embedText(text: string): Promise<number[]> {
  const result = await embed({
    model: gateway.embeddingModel(TECHNIQUE_EMBEDDING_MODEL_ID),
    value: text,
  });

  try {
    const tokens = result.usage.tokens;
    await prisma.llmUsage.create({
      data: {
        feature: "technique-embedding",
        model: TECHNIQUE_EMBEDDING_MODEL_ID,
        inputTokens: tokens,
        outputTokens: 0,
        totalTokens: tokens,
        costMicroUsd: Math.round((tokens / 1_000_000) * EMBEDDING_COST_USD_PER_1M_TOKENS * 1_000_000),
      },
    });
  } catch (err) {
    console.error("[ai] failed to record technique-embedding usage", err);
  }

  return result.embedding;
}

/**
 * Embeds one technique's composed copy and writes `embedding`/
 * `embeddingModel`/`embeddingUpdatedAt`/`embeddingSourceHash` back onto its
 * row via raw SQL (the vector column has no Prisma-native write path).
 * Callers (the admin save action, the bulk backfill script) are responsible
 * for deciding *whether* to call this — compare `techniqueEmbeddingSourceHash`
 * against the stored one first so an unrelated field edit doesn't spend a
 * call for no reason.
 */
export async function embedAndSaveTechnique(technique: {
  id: string;
  name: string;
  description: string;
  triggerExamples: readonly string[];
}): Promise<void> {
  const text = techniqueEmbeddingText(technique);
  const embedding = await embedText(text);
  const hash = techniqueEmbeddingSourceHash(technique);

  await prisma.$executeRawUnsafe(
    `UPDATE "technique" SET "embedding" = $1::vector, "embeddingModel" = $2, "embeddingUpdatedAt" = now(), "embeddingSourceHash" = $3 WHERE "id" = $4`,
    toVectorLiteral(embedding),
    TECHNIQUE_EMBEDDING_MODEL_ID,
    hash,
    technique.id,
  );
}
