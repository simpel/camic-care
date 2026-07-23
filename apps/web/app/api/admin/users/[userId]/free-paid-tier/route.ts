import { prisma } from "@repo/db";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.role !== "admin") {
    throw new Error("Forbidden");
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    await requireAdmin();

    const { userId } = await params;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    await prisma.freePaidTier.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    return Response.json({
      success: true,
      user: { id: user.id, email: user.email, paid: true },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error granting free paid tier:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    await requireAdmin();

    const { userId } = await params;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    await prisma.freePaidTier.delete({
      where: { userId },
    }).catch(() => {
      // User didn't have free paid tier, which is fine
    });

    return Response.json({
      success: true,
      revoked: true,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error revoking free paid tier:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
