import { Prisma, prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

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

    const profileId = await resolveProfileId(userId);
    await prisma.freePaidTier.upsert({
      where: { profileId },
      update: {},
      create: { profileId },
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

    const profileId = await resolveProfileId(userId);
    try {
      await prisma.freePaidTier.delete({ where: { profileId } });
    } catch (error) {
      // Record already didn't exist, which is fine — anything else propagates.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025")) {
        throw error;
      }
    }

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
