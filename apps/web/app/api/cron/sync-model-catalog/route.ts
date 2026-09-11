import { NextResponse } from "next/server";
import { syncGatewayModelCatalog } from "@repo/ai";
import { requireCronAuth } from "@/lib/cron-auth";

/**
 * Nightly snapshot of the AI Gateway's model catalog into `GatewayModel`
 * (issue #159, part of #157's admin-configurable model presets) — sibling to
 * `reconcile-model-rates`, same 04:00 UTC slot, but a separate route: this
 * hits `getAvailableModels()`, not `getSpendReport()`, and writes a
 * different table. See `packages/ai/src/gateway-catalog-sync.ts` for the
 * sync logic and failure-mode rationale.
 */
export async function GET(request: Request) {
  const unauthorized = requireCronAuth(request);
  if (unauthorized) return unauthorized;

  const summary = await syncGatewayModelCatalog();

  console.log(`[cron/sync-model-catalog] done synced=${summary.synced}`);

  return NextResponse.json(summary);
}
