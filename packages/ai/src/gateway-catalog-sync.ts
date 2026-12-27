import "server-only";
import { createGateway } from "@ai-sdk/gateway";
import { prisma } from "@repo/db";

/**
 * Snapshots the AI Gateway's model catalog into `GatewayModel` (issue #159,
 * part of #157's admin-configurable model presets). Sibling to
 * `reconciliation.ts`'s `reconcileModelRates` — same "cron + manual button"
 * shape, same optional-injected-gateway testability pattern — but a
 * deliberately separate function/table/cron: different Gateway endpoint
 * (`getAvailableModels`, not `getSpendReport`), different failure mode, no
 * data dependency between the two.
 *
 * Upserts every row regardless of `modelType` — the catalog stays the full
 * source of truth; only the preset picker later filters to
 * `modelType: "language"`. Never deletes a row, only upserts and bumps
 * `lastSeenAt`, so a `ModelPreset.gatewayModelId` FK can never break — see
 * issue #165.
 */

/** The one gateway method this module calls, as a narrow local interface —
 * same reasoning as `reconciliation.ts`'s `GatewaySpendReport`: lets a test
 * hand in a stub instead of hitting the real AI Gateway. */
export type GatewayModelCatalog = {
  getAvailableModels(): Promise<{
    models: Array<{
      id: string;
      name: string;
      description?: string | null;
      pricing?: {
        input: string;
        output: string;
        cachedInputTokens?: string;
        cacheCreationInputTokens?: string;
      } | null;
      specification: { provider: string };
      modelType?: string | null;
    }>;
  }>;
};

export type CatalogSyncSummary = {
  synced: number;
};

/** `pricing` fields are USD-per-token strings, optional/nullable. Null stays
 * null, never coerced to 0 — see the `GatewayModel` doc comment. */
function parsePricingField(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Runs one catalog sync pass. Safe to call repeatedly (upsert-in-place) and
 * from two call sites — the nightly cron and `/admin/models`'s manual
 * the "Sync models from Gateway" operation on /admin/operations, which doubles
 * as the first-run seeding path since the
 * table starts empty. A failure here must never propagate to a caller that
 * can't afford it (a metered LLM call): this function's own failure leaves
 * `GatewayModel` at its last-known-good state, and callers are expected to
 * catch/log rather than let it block anything downstream.
 */
export async function syncGatewayModelCatalog(opts?: {
  gateway?: GatewayModelCatalog;
}): Promise<CatalogSyncSummary> {
  // Defaults to `createGateway()`, which reads `AI_GATEWAY_API_KEY` from the
  // environment itself — nothing here handles the key directly.
  const gateway = opts?.gateway ?? createGateway();

  const { models } = await gateway.getAvailableModels();
  const now = new Date();

  for (const model of models) {
    await prisma.gatewayModel.upsert({
      where: { id: model.id },
      create: {
        id: model.id,
        name: model.name,
        description: model.description ?? null,
        provider: model.specification.provider,
        modelType: model.modelType ?? null,
        pricingInputUsdPerToken: parsePricingField(model.pricing?.input),
        pricingOutputUsdPerToken: parsePricingField(model.pricing?.output),
        pricingCachedInputUsdPerToken: parsePricingField(model.pricing?.cachedInputTokens),
        pricingCacheCreationUsdPerToken: parsePricingField(model.pricing?.cacheCreationInputTokens),
        firstSeenAt: now,
        lastSeenAt: now,
      },
      update: {
        name: model.name,
        description: model.description ?? null,
        provider: model.specification.provider,
        modelType: model.modelType ?? null,
        pricingInputUsdPerToken: parsePricingField(model.pricing?.input),
        pricingOutputUsdPerToken: parsePricingField(model.pricing?.output),
        pricingCachedInputUsdPerToken: parsePricingField(model.pricing?.cachedInputTokens),
        pricingCacheCreationUsdPerToken: parsePricingField(model.pricing?.cacheCreationInputTokens),
        lastSeenAt: now,
      },
    });
  }

  return { synced: models.length };
}
