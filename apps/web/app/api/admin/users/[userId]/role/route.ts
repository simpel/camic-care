import { prisma } from "@repo/db";
import { requireAdmin } from "@/lib/require-admin";

const ROLES = ["user", "admin"] as const;
type Role = (typeof ROLES)[number];

function isRole(value: unknown): value is Role {
  return typeof value === "string" && ROLES.includes(value as Role);
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const session = await requireAdmin();

    const { userId } = await params;
    const body = await req.json();

    if (!isRole(body.role)) {
      return Response.json(
        { error: `role must be one of: ${ROLES.join(", ")}` },
        { status: 400 },
      );
    }

    if (userId === session.user.id && body.role !== "admin") {
      return Response.json(
        { error: "You cannot remove your own admin role." },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    await prisma.user.update({
      where: { id: userId },
      data: { role: body.role },
    });

    return Response.json({
      success: true,
      user: { id: user.id, email: user.email, role: body.role },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error updating user role:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
