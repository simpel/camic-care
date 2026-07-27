import { revokeInviteCode } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;

    await revokeInviteCode(id);

    return Response.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error revoking invite code:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
