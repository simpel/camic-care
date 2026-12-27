import { suspendUser } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const session = await requireAdmin();
    const { userId } = await params;

    if (userId === session.user.id) {
      return Response.json(
        { error: "You cannot suspend your own admin account." },
        { status: 400 },
      );
    }

    const body = await req.json();
    const banned = Boolean(body.banned);
    const banReason = typeof body.banReason === "string" ? body.banReason : null;

    const user = await suspendUser({
      userId,
      banned,
      banReason,
    });

    return Response.json({
      success: true,
      user,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error updating user suspension status:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
