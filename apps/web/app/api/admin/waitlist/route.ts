import { listWaitlistEntries } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

export async function GET() {
  try {
    await requireAdmin();
    const entries = await listWaitlistEntries();
    return Response.json({ entries });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error listing waitlist entries:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
