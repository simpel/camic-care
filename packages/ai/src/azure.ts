import "server-only";
import { createAzure } from "@ai-sdk/azure";

/**
 * The one provider instance every model call goes through — Microsoft Foundry
 * (Azure OpenAI) on its v1 API, `https://{AZURE_RESOURCE_NAME}.openai.azure.com/openai/v1`.
 * Model ids are deployment names; see `azure-models.ts`.
 *
 * Both settings are read lazily, per request, by the provider: a missing
 * `AZURE_RESOURCE_NAME` or `AZURE_API_KEY` doesn't fail at import or boot, it
 * fails the call that needed it — the same way a missing AI key always has
 * here, so the fail-open/fail-closed handling around each call site still
 * decides what the user sees.
 */
export const azure = createAzure({
  resourceName: process.env.AZURE_RESOURCE_NAME,
  apiKey: process.env.AZURE_API_KEY,
});
