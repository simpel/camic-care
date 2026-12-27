import { prisma } from "@repo/db";
import {
  GATED_FEATURES,
  catalogModelName,
  isCatalogLanguageModel,
  isSafetyReviewedModel,
  refreshFeaturePresetCache,
  type Feature,
} from "@repo/ai";
import { requireAdmin } from "@/lib/require-admin";
import { presetSchema } from "@/src/features/admin/models/schema";

/** Edits a `ModelPreset` (issue #160/#164). Re-parses the client's
 * react-hook-form values server-side. Turning `isDefault` off on the
 * current default preset is rejected — that would leave zero defaults,
 * the same invariant issue #165 protects on the delete path ("at least one
 * default must always exist" is a guard a DB constraint can't express).
 * Use "Set as default" on a different preset instead, which flips both
 * atomically. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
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
  const body = await req.json();
  const parsed = presetSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid preset" }, { status: 400 });
  }
  const { name, gatewayModelId, marginPercent, isDefault } = parsed.data;

  const existing = await prisma.modelPreset.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Preset not found" }, { status: 404 });
  }
  if (existing.isDefault && !isDefault) {
    return Response.json(
      { error: "At least one preset must be default — set another preset as default instead of unsetting this one." },
      { status: 400 },
    );
  }

  if (!isCatalogLanguageModel(gatewayModelId)) {
    return Response.json({ error: `Unknown model "${gatewayModelId}" — not a language model this app uses (models-catalog.ts).` }, { status: 400 });
  }

  // Safety-reviewed allowlist enforcement (issue #188), defense-in-depth
  // alongside the assignment-write check in
  // app/api/admin/models/assignments/[feature]/route.ts: a preset is shared
  // across features, so repointing an already-assigned preset's model is
  // just as much a silent routing change for a gated feature (e.g. chat) as
  // reassigning that feature would be — a cost-optimization edit here must
  // not bypass the allowlist just because it went through the preset form
  // instead of the assignment table.
  const gatedAssignment = await prisma.featureModelAssignment.findFirst({
    where: { presetId: id, feature: { in: Array.from(GATED_FEATURES) } },
  });
  if (gatedAssignment && !isSafetyReviewedModel(gatedAssignment.feature as Feature, gatewayModelId)) {
    return Response.json(
      {
        error: `This preset backs "${gatedAssignment.feature}", a safety-gated feature — "${gatewayModelId}" isn't on its allowlist (see SAFETY_REVIEWED_MODEL_IDS in packages/ai/src/model-safety.ts). Reassign ${gatedAssignment.feature} to a different preset first, or pick an allowlisted model.`,
      },
      { status: 400 },
    );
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
      if (isDefault) {
        await tx.modelPreset.updateMany({ where: { isDefault: true, id: { not: id } }, data: { isDefault: false } });
      }
      return tx.modelPreset.update({
        where: { id },
        data: { name, gatewayModelId, marginPercent, isDefault },
      });
    });

    await refreshFeaturePresetCache();
    return Response.json({ preset });
  } catch (error) {
    console.error("Error updating model preset:", error);
    return Response.json({ error: "Failed to update preset" }, { status: 500 });
  }
}

/** Deletes a `ModelPreset` — blocked, not cascaded (issue #165). Only a
 * preset with zero active `FeatureModelAssignment` rows and that isn't the
 * default can be deleted; the DB's `onDelete: Restrict` FK is the last-resort
 * backstop if this check and a concurrent assignment race each other. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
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
  const preset = await prisma.modelPreset.findUnique({
    where: { id },
    include: { _count: { select: { assignments: true } } },
  });
  if (!preset) {
    return Response.json({ error: "Preset not found" }, { status: 404 });
  }
  if (preset.isDefault) {
    return Response.json(
      { error: "The default preset can't be deleted — set another preset as default first." },
      { status: 400 },
    );
  }
  if (preset._count.assignments > 0) {
    const n = preset._count.assignments;
    return Response.json(
      { error: `${n} feature${n === 1 ? "" : "s"} use this preset — reassign them before deleting.` },
      { status: 400 },
    );
  }

  try {
    await prisma.modelPreset.delete({ where: { id } });
    await refreshFeaturePresetCache();
    return Response.json({ success: true });
  } catch (error) {
    console.error("Error deleting model preset:", error);
    return Response.json({ error: "Failed to delete preset" }, { status: 500 });
  }
}
