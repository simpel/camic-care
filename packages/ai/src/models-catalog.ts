/**
 * The OpenAI models this app uses — the one list of model ids in code.
 *
 * Each id is the bare OpenAI model name: what goes to the API, what
 * `ModelPreset.gatewayModelId`, `RetrievalConfig.embeddingModelId` and
 * `LlmUsage.model` store, and what `MODEL_PRICES` is keyed by. Anything that
 * offers a choice of model (the `/admin/models` picker, the preset write
 * routes) offers this list.
 *
 * No imports, so client components (the `/admin/models` picker) can
 * value-import it via `@repo/ai/models-catalog` without pulling Prisma or the
 * provider into the browser bundle.
 */

export type CatalogModelKind = "language" | "embedding" | "image";

export type CatalogModel = {
  /** The OpenAI model id. */
  id: string;
  name: string;
  kind: CatalogModelKind;
};

export const CHAT_MODEL_ID = "gpt-6-luna";
export const EMBEDDING_MODEL_ID = "text-embedding-3-small";
export const IMAGE_MODEL_ID = "gpt-image-2";

export const CATALOG_MODELS: readonly CatalogModel[] = [
  { id: CHAT_MODEL_ID, name: "GPT-6 Luna", kind: "language" },
  { id: EMBEDDING_MODEL_ID, name: "text-embedding-3-small", kind: "embedding" },
  { id: IMAGE_MODEL_ID, name: "GPT Image 2", kind: "image" },
];

export const CATALOG_LANGUAGE_MODELS: readonly CatalogModel[] = CATALOG_MODELS.filter((m) => m.kind === "language");

/** Whether `id` is a language model this app uses — the server-side check
 * both preset write paths run, so a preset can't point at anything else. */
export function isCatalogLanguageModel(id: string): boolean {
  return CATALOG_LANGUAGE_MODELS.some((m) => m.id === id);
}

export function catalogModelName(id: string): string {
  return CATALOG_MODELS.find((m) => m.id === id)?.name ?? id;
}
