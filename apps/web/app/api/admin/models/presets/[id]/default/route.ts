import { prisma } from "@repo/db";
import { refreshFeaturePresetCache } from "@repo/ai";
import { requireAdmin } from "@/lib/require-admin";

/** Fast path for the presets table's "Set as default" row action — flips
 * the flag atomically (clear old default, set this one) without going
 * through the full edit form. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  const { id } = await params;
  const existing = await prisma.modelPreset.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Preset not found" }, { status: 404 });
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (!existing.isDefault) {
        await tx.modelPreset.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
        await tx.modelPreset.update({ where: { id }, data: { isDefault: true } });
      }
    });

    await refreshFeaturePresetCache();
    return Response.json({ success: true });
  } catch (error) {
    console.error("Error setting default model preset:", error);
    return Response.json({ error: "Failed to set default preset" }, { status: 500 });
  }
}
