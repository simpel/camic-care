import { prisma } from "@repo/db";
import { catalogModelName, isCatalogLanguageModel, refreshFeaturePresetCache } from "@repo/ai";
import { requireAdmin } from "@/lib/require-admin";
import { presetSchema } from "@/src/features/admin/models/schema";

/** Creates a `ModelPreset` (issue #160/#164). Re-parses the client's
 * react-hook-form values server-side — the resolver is a convenience, this
 * is the real check. */
export async function POST(req: Request) {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  const body = await req.json();
  const parsed = presetSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid preset" }, { status: 400 });
  }
  const { name, gatewayModelId, marginPercent, isDefault } = parsed.data;

  if (!isCatalogLanguageModel(gatewayModelId)) {
    return Response.json({ error: `Unknown model "${gatewayModelId}" — not a language model this app uses (models-catalog.ts).` }, { status: 400 });
  }

  try {
    const preset = await prisma.$transaction(async (tx) => {
      // The FK target. The migration that moved to OpenAI inserted a row per
      // catalog model; this keeps a model added to models-catalog.ts later
      // from failing the FK.
      await tx.gatewayModel.upsert({
        where: { id: gatewayModelId },
        create: { id: gatewayModelId, name: catalogModelName(gatewayModelId), provider: "openai", modelType: "language" },
        update: {},
      });
      // Clear the existing default first — the partial unique index on
      // ModelPreset.isDefault only tolerates one row at a time, and this
      // order (clear, then set) never trips it mid-transaction.
      if (isDefault) {
        await tx.modelPreset.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      }
      return tx.modelPreset.create({ data: { name, gatewayModelId, marginPercent, isDefault } });
    });

    await refreshFeaturePresetCache();
    return Response.json({ preset });
  } catch (error) {
    console.error("Error creating model preset:", error);
    return Response.json({ error: "Failed to create preset" }, { status: 500 });
  }
}
