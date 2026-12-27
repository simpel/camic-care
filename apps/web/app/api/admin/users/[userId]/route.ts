import { deleteUser } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const session = await requireAdmin();
    const { userId } = await params;

    if (userId === session.user.id) {
      return Response.json(
        { error: "You cannot delete your own admin account." },
        { status: 400 },
      );
    }

    const deleted = await deleteUser({ userId });

    return Response.json({
      success: true,
      deletedUser: deleted,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error deleting user:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
