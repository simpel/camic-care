/**
 * Which embedding models the cue index may be built with.
 *
 * ## Why an allowlist rather than the Gateway catalogue
 *
 * `TechniqueCue.embedding` is declared `vector(1536)`. That width is in the
 * schema, in five migrations, and in every stored vector; changing it is a
 * rewrite of the whole index rather than a configuration change. So the set of
 * models an admin may choose from is not "the embedding models the Gateway
 * offers" — it is "the models that produce exactly 1536 dimensions", and that
 * is a much smaller set which nothing outside this file can enumerate.
 *
 * The lock is therefore the list itself: every entry produces 1536, so
 * membership *is* the dimension check, and the save path validates membership
 * server-side rather than trusting a `<select>`. A model reaching the
 * `vector(1536)` column at the wrong width would be rejected by Postgres with
 * a raw-SQL error from inside a bulk embed — technically safe, and a terrible
 * way to find out.
 *
 * ## Why the file has no Prisma import
 *
 * `/admin/operations` renders the picker and its cost estimate client-side, so
 * this has to be value-importable from a client component. Same reasoning and
 * the same shape as `@repo/ai/admin-image`'s `MODEL_CATALOG` — see
 * `.agents/rules/ai/subpath-exports.md`. Everything that needs a database or a
 * Gateway call lives in `technique-embedding.ts`, which is `server-only`.
 *
 * ## What is deliberately not here
 *
 * Models whose native width is not 1536 and which have no principled way to
 * reach it. `text-embedding-3-large` is included because OpenAI's `dimensions`
 * parameter is a documented, Matryoshka-trained truncation rather than a
 * lossy slice — asking for 1536 gives a vector that is *meant* to be used at
 * 1536. A 1024-dimension model padded or a 768 one stretched would be neither
 * of those things, and the failure would be invisible: search would still
 * return results, just worse ones.
 */

/** The width of the `vector(1536)` column every cue is stored in. Not a
 * preference — the schema's own number, restated here so a candidate model can
 * be checked against it. */
export const EMBEDDING_DIMENSIONS = 1536;

export type EmbeddingModel = {
  /** The Gateway model id, stored on `RetrievalConfig.embeddingModelId` and on
   * every `TechniqueCue.embeddingModel`. */
  id: string;
  label: string;
  /** What the model returns when asked for nothing in particular. */
  nativeDimensions: number;
  /** Provider options needed to make it return `EMBEDDING_DIMENSIONS`, keyed by
   * provider name the way `getProviderOptions` is — so a request routed to a
   * different provider ignores them instead of erroring. Absent when the model
   * is natively the right width.
   *
   * Scalars only, deliberately: the AI SDK types `providerOptions` as JSON, and
   * declaring it `unknown` here made the whole object unassignable at the call
   * site. Nothing an embedding call needs is nested anyway. */
  providerOptions?: Record<string, Record<string, string | number | boolean>>;
  /** List price, USD per million tokens. Informational, like
   * `MODEL_PRICES` — nothing here is metered against a credit balance, since
   * catalogue curation has no `Profile` to charge. */
  costUsdPer1MTokens: number;
  /** One line on why somebody would pick this. Rendered in the picker. */
  note: string;
};

export const EMBEDDING_MODELS: EmbeddingModel[] = [
  {
    id: "openai/text-embedding-3-small",
    label: "OpenAI text-embedding-3-small",
    nativeDimensions: 1536,
    costUsdPer1MTokens: 0.02,
    note: "The default. Natively 1536, and cheap enough that re-embedding the whole catalogue costs about a cent.",
  },
  {
    id: "openai/text-embedding-3-large",
    label: "OpenAI text-embedding-3-large (1536)",
    nativeDimensions: 3072,
    // Documented and Matryoshka-trained: the model is explicitly built so a
    // truncated vector is still a usable vector. Keyed by provider so the
    // Gateway forwards it only to OpenAI.
    providerOptions: { openai: { dimensions: EMBEDDING_DIMENSIONS } },
    costUsdPer1MTokens: 0.13,
    note: "Stronger retrieval, six times the price, asked for 1536 dimensions rather than its native 3072.",
  },
  {
    id: "openai/text-embedding-ada-002",
    label: "OpenAI text-embedding-ada-002 (legacy)",
    nativeDimensions: 1536,
    costUsdPer1MTokens: 0.1,
    note: "The previous generation. Here only as a way back if a newer model measurably regresses recall.",
  },
];

export const DEFAULT_EMBEDDING_MODEL_ID = EMBEDDING_MODELS[0]!.id;

/** The model, or null when the id is not one this index may be built with. The
 * null case is a rejection, not a fallback: see `resolveEmbeddingModel`. */
export function findEmbeddingModel(id: string): EmbeddingModel | null {
  return EMBEDDING_MODELS.find((model) => model.id === id) ?? null;
}

/** The membership check both write paths call. Server-side, always — the
 * picker filtering its own options is convenience, not enforcement. */
export function isAllowedEmbeddingModel(id: string): boolean {
  return findEmbeddingModel(id) !== null;
}

export function embeddingModelLabel(id: string): string {
  return findEmbeddingModel(id)?.label ?? id;
}

/**
 * Rough cost of embedding a whole catalogue, in USD.
 *
 * Cues are short — a sentence or two, so a handful of tokens each. This is a
 * bound to put on a confirmation dialog rather than an accounting figure, and
 * it is deliberately generous: an admin about to invalidate every vector in the
 * index should see a number that cannot turn out to have been an underestimate.
 */
export const ESTIMATED_TOKENS_PER_CUE = 40;

export function estimateReembedCostUsd(cueCount: number, modelId: string): number {
  const model = findEmbeddingModel(modelId);
  if (!model) return 0;
  return (cueCount * ESTIMATED_TOKENS_PER_CUE * model.costUsdPer1MTokens) / 1_000_000;
}
