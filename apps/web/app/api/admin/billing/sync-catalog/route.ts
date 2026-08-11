import { syncAllPriceTiers, syncAllCreditPacks } from "@repo/billing";
import { requireAdmin } from "@/lib/require-admin";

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
    const [tierSummary, packSummary] = await Promise.all([syncAllPriceTiers(), syncAllCreditPacks()]);
    return Response.json({
      productsScanned: tierSummary.productsScanned + packSummary.productsScanned,
      activeTiers: tierSummary.activeTiers,
      activeCreditPacks: packSummary.activePacks,
    });
  } catch (error) {
    console.error("Error syncing catalog:", error);
    return Response.json({ error: "Failed to sync catalog" }, { status: 500 });
  }
}
