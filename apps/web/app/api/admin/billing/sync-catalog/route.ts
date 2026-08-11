import { syncAllPriceTiers } from "@repo/billing";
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
    const summary = await syncAllPriceTiers();
    return Response.json(summary);
  } catch (error) {
    console.error("Error syncing price tier catalog:", error);
    return Response.json({ error: "Failed to sync catalog" }, { status: 500 });
  }
}
