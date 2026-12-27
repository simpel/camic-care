/**
 * The Microsoft Foundry (Azure OpenAI) deployments this app can call — the
 * one list of model ids in code.
 *
 * Each id is an Azure *deployment name*, not a provider/model pair: it is what
 * goes in the request URL, what `ModelPreset.gatewayModelId`,
 * `RetrievalConfig.embeddingModelId` and `LlmUsage.model` store, and what
 * `MODEL_PRICES` is keyed by. The deployments themselves are defined in
 * simpel/infra `azure/variables.tf` (`var.deployments`); adding one here
 * without deploying it there gets a 404 from Azure, and vice versa the app
 * simply can't pick it.
 *
 * No imports, so client components (the `/admin/models` picker) can
 * value-import it via `@repo/ai/azure-models` without pulling Prisma or the
 * provider into the browser bundle.
 */

export type AzureModelKind = "language" | "embedding" | "image";

export type AzureModel = {
  /** The deployment name. */
  id: string;
  name: string;
  kind: AzureModelKind;
};

export const AZURE_CHAT_MODEL_ID = "gpt-6-luna";
export const AZURE_EMBEDDING_MODEL_ID = "text-embedding-3-small";
// Declared in simpel/infra but not yet deployed (no quota at the time of the
// move to Azure): until it is, image generation fails with a 404 from Azure,
// which the admin hero-image actions report per image rather than crashing.
export const AZURE_IMAGE_MODEL_ID = "gpt-image-2";

export const AZURE_MODELS: readonly AzureModel[] = [
  { id: AZURE_CHAT_MODEL_ID, name: "GPT-6 Luna", kind: "language" },
  { id: AZURE_EMBEDDING_MODEL_ID, name: "text-embedding-3-small", kind: "embedding" },
  { id: AZURE_IMAGE_MODEL_ID, name: "GPT Image 2", kind: "image" },
];

export const AZURE_LANGUAGE_MODELS: readonly AzureModel[] = AZURE_MODELS.filter((m) => m.kind === "language");

/** Whether `id` is a deployed language model — the server-side check both
 * preset write paths run, so a preset can't point at something Azure would
 * 404 on. */
export function isAzureLanguageModel(id: string): boolean {
  return AZURE_LANGUAGE_MODELS.some((m) => m.id === id);
}

export function azureModelName(id: string): string {
  return AZURE_MODELS.find((m) => m.id === id)?.name ?? id;
}
