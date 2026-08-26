import "server-only";
import { createHash } from "node:crypto";
import { gateway } from "@ai-sdk/gateway";
import { embed } from "ai";
import { prisma } from "@repo/db";

/**
 * Semantic search over the technique catalogue, embedded **per cue** rather
 * than per technique.
 *
 * The previous shape gave each technique one vector over
 * `name + description + triggerExamples`. That was a centroid, and a centroid
 * of heterogeneous text is close to none of its parts: averaging a clinical
 * one-liner ("Rapidly lower extreme emotional arousal using body-based crisis
 * survival skills") with three colloquial utterances ("I feel like I'm going to
 * explode") lands the vector between two registers and near neither. The
 * trigger examples were the only real user-language asset in the catalogue and
 * they were being diluted by the copy sitting beside them.
 *
 * Each `TechniqueCue` now carries its own vector, and `searchTechniques` scores
 * a technique as `MAX()` over its cues (see `@repo/db/queries`). Two
 * consequences worth knowing:
 *
 * - **A cue embeds its own text verbatim.** No technique name, no kind label,
 *   no surrounding prose. Prefixing anything shared would pull all of one
 *   technique's cues toward each other, which is precisely the averaging this
 *   change exists to remove.
 * - **More cues are now monotonically better.** Under a centroid every added
 *   example diluted the others, so authoring was self-limiting; under
 *   max-over-cues an extra cue can only add a way to be found.
 *
 * Deliberately **not** routed through `run-llm.ts`, the same sanctioned
 * exception as `admin-image-generate.ts`'s `generateHeroImage`: this is
 * admin/content-curation work over a few hundred catalogue rows, not a
 * user-facing paid feature — there's no `Profile` to charge per call, and
 * embedding a technique's own copy isn't something a user's credit balance
 * should ever be debited for. `embedQuery` is the same call on the read side,
 * and is likewise unmetered: a bounded lookup, not open-ended reasoning. See
 * packages/ai/AGENTS.md.
 */

export const TECHNIQUE_EMBEDDING_MODEL_ID = "openai/text-embedding-3-small";
export const TECHNIQUE_EMBEDDING_DIMENSIONS = 1536;

/** List prices this model is billed at (USD per 1M tokens) — informational
 * only, the same "record what it cost" spirit as generateHeroImage's
 * per-image cost, not a rate anything is metered against. */
const EMBEDDING_COST_USD_PER_1M_TOKENS = 0.02;

export type EmbeddableCue = {
  id: string;
  text: string;
};

/** The exact text a cue's embedding is computed from. Verbatim, for the reason
 * in this module's doc comment — keep this in sync with whatever
 * `cueEmbeddingSourceHash` hashes, since the hash is what gates recomputation. */
export function cueEmbeddingText(cue: Pick<EmbeddableCue, "text">): string {
  return cue.text;
}

/** Fingerprint of the text an embedding was computed from — same convention as
 * `Insight.fingerprint`/`Profile.formulationStale`: an admin save only needs to
 * recompute when the source text actually changed.
 *
 * The model id is folded in so that switching `TECHNIQUE_EMBEDDING_MODEL_ID`
 * invalidates every stored hash on its own. Without that, a model swap would
 * leave every row's hash matching while its vector belonged to a different
 * embedding space — stale in the one way nothing would detect. */
export function cueEmbeddingSourceHash(cue: Pick<EmbeddableCue, "text">): string {
  return createHash("sha256")
    .update(`${TECHNIQUE_EMBEDDING_MODEL_ID}\n${cueEmbeddingText(cue)}`)
    .digest("hex");
}

/** Formats a raw embedding vector as the `'[0.1,0.2,...]'` literal pgvector
 * expects in a `$queryRaw`/`$executeRaw` call — Prisma has no native vector
 * scalar (the columns are declared `Unsupported("vector(1536)")`), so every
 * read and write of one goes through raw SQL. */
export function toVectorLiteral(embedding: readonly number[]): string {
  return `[${embedding.join(",")}]`;
}

/**
 * Embeds one arbitrary piece of text against the catalogue's model, so cues and
 * queries land in the same vector space. Records an `LlmUsage` row purely for
 * cost visibility (mirrors `generateHeroImage`) — never metered against a
 * `Profile`'s credit balance.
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

/** A live search query, embedded into the same space as the cues. Named apart
 * from `embedText` so the read path reads as a read path at its call sites
 * (`chat/tools.ts`, `@repo/mcp`, the article CTA, the session-invite resolver). */
export async function embedQuery(query: string): Promise<number[]> {
  return embedText(query);
}

/**
 * Embeds one cue and writes `embedding`/`embeddingModel`/`embeddingUpdatedAt`/
 * `embeddingSourceHash` back onto its row via raw SQL (the vector column has no
 * Prisma-native write path).
 *
 * Callers decide *whether* to call this — compare `cueEmbeddingSourceHash`
 * against the stored one first so an unrelated field edit doesn't spend a call
 * for no reason. `embedStaleCues` below does exactly that in bulk.
 */
export async function embedAndSaveCue(cue: EmbeddableCue): Promise<void> {
  const embedding = await embedText(cueEmbeddingText(cue));

  await prisma.$executeRawUnsafe(
    `UPDATE "technique_cue" SET "embedding" = $1::vector, "embeddingModel" = $2, "embeddingUpdatedAt" = now(), "embeddingSourceHash" = $3 WHERE "id" = $4`,
    toVectorLiteral(embedding),
    TECHNIQUE_EMBEDDING_MODEL_ID,
    cueEmbeddingSourceHash(cue),
    cue.id,
  );
}

/** How many cues are embedded at once by `embedStaleCues`.
 *
 * Chosen to cut a cold catalogue's wall-clock by roughly an order of magnitude
 * without becoming a thundering herd: this runs unattended (a nightly cron, a
 * preview build) against a shared Gateway account that user-facing chat traffic
 * is also spending, so the ceiling matters more than the throughput. Raise it
 * only with a rate-limit story. */
const EMBED_CONCURRENCY = 8;

export type EmbedStaleCuesResult = {
  embedded: number;
  skipped: number;
  failed: number;
};

/**
 * Embeds every cue whose stored hash doesn't match its current text — the one
 * function behind all three automated entry points (the preview build step, the
 * nightly cron, and the admin "re-embed" action), so none of them can drift
 * from the others.
 *
 * This closes a real gap rather than adding a nicety. `@repo/db`'s `build`
 * runs `prisma generate && prisma migrate deploy && seed-if-preview` and never
 * embedded anything, and the old bulk script was in no build chain at all — so
 * every preview deployment came up with `embedding = NULL` on every row and
 * semantic search silently returned nothing there. A seeded catalogue is not a
 * searchable one until this has run.
 *
 * Per-cue failures are counted and logged rather than thrown: one bad row
 * shouldn't cost the rest of the batch, and a partially embedded catalogue
 * still searches (max-over-cues simply has fewer cues to consider).
 *
 * Stale cues are embedded `EMBED_CONCURRENCY` at a time rather than one after
 * another. This used to be a plain `for` loop with an awaited call in it, which
 * is ~330 serial Gateway round-trips on a cold catalogue — tolerable for the
 * nightly cron, but this same function runs in the preview build step, where it
 * sits on the critical path of a deployment becoming usable at all (an
 * unembedded catalogue returns nothing from search). Failure semantics are
 * unchanged because they were already per-cue: each task owns its own
 * try/catch, so a bad row still costs only itself.
 */
export async function embedStaleCues(
  opts: { force?: boolean; onProgress?: (message: string) => void } = {},
): Promise<EmbedStaleCuesResult> {
  const cues = await prisma.techniqueCue.findMany({
    select: {
      id: true,
      text: true,
      embeddingSourceHash: true,
      technique: { select: { name: true } },
    },
    orderBy: { id: "asc" },
  });

  let embedded = 0;
  let skipped = 0;
  let failed = 0;

  // Staleness is a pure comparison against text already in hand, so it is
  // settled up front rather than inside the workers — that keeps `skipped`
  // exact regardless of how the remaining work is scheduled.
  const stale = cues.filter(
    (cue) => opts.force || cue.embeddingSourceHash !== cueEmbeddingSourceHash(cue),
  );
  skipped = cues.length - stale.length;

  // A shared cursor rather than fixed slices: cues differ in length and the
  // Gateway differs in mood, so pre-partitioning would leave workers idle
  // behind whichever chunk drew the slow calls.
  let cursor = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const cue = stale[cursor++];
      if (!cue) return;
      try {
        await embedAndSaveCue(cue);
        embedded++;
        opts.onProgress?.(`embedded: ${cue.technique.name} — ${cue.text.slice(0, 60)}`);
      } catch (err) {
        failed++;
        console.error(`[ai] failed to embed cue ${cue.id}`, err);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(EMBED_CONCURRENCY, stale.length) }, () => worker()),
  );

  return { embedded, skipped, failed };
}

/** How many cues would be embedded by the next run — surfaced in `/admin/cues`
 * so a stale or never-embedded catalogue is visible rather than only showing up
 * as search quietly returning less than it should. */
export async function countStaleCues(): Promise<number> {
  const cues = await prisma.techniqueCue.findMany({
    select: { text: true, embeddingSourceHash: true },
  });
  return cues.filter((cue) => cue.embeddingSourceHash !== cueEmbeddingSourceHash(cue)).length;
}
