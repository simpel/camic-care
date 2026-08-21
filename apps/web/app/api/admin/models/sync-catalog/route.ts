import { syncGatewayModelCatalog } from "@repo/ai";
import { requireAdmin } from "@/lib/require-admin";

/** Manual recovery/first-run path for `GatewayModel` — invokes the same sync
 * function as the nightly cron. See the "Sync models from Gateway" operation on /admin/operations and
 * `packages/ai/src/gateway-catalog-sync.ts`. */
export async function POST() {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  try {
    const summary = await syncGatewayModelCatalog();
    return Response.json(summary);
  } catch (error) {
    console.error("Error syncing model catalog:", error);
    return Response.json({ error: "Failed to sync model catalog" }, { status: 500 });
  }
}
