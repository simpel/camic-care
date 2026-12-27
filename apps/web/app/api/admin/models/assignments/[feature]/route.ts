import { prisma } from "@repo/db";
import { ALL_FEATURES, isSafetyReviewedModel, refreshFeaturePresetCache, type Feature } from "@repo/ai";
import { requireAdmin } from "@/lib/require-admin";

function isFeature(value: string): value is Feature {
  return (ALL_FEATURES as string[]).includes(value);
}

/** Sets (upserts) which `ModelPreset` a `Feature` resolves to (issue #160)
 * — the feature-assignment table's per-row `Select` fires this immediately
 * `onValueChange`, per this repo's save-on-blur convention for
 * toggle/select controls. */
export async function PUT(req: Request, { params }: { params: Promise<{ feature: string }> }) {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error checking admin session:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }

  const { feature } = await params;
  if (!isFeature(feature)) {
    return Response.json({ error: "Unknown feature" }, { status: 400 });
  }

  const body = await req.json();
  const presetId = typeof body.presetId === "string" ? body.presetId : undefined;
  if (!presetId) {
    return Response.json({ error: "presetId is required" }, { status: 400 });
  }

  const preset = await prisma.modelPreset.findUnique({ where: { id: presetId } });
  if (!preset) {
    return Response.json({ error: "Preset not found" }, { status: 404 });
  }

  // Safety-reviewed allowlist enforcement (issue #188): chat (and any other
  // clinically-adjacent feature in GATED_FEATURES) may only be assigned a
  // preset backed by a model that's actually been reviewed for it — see
  // packages/ai/src/model-safety.ts. A no-op for every other feature.
  if (!isSafetyReviewedModel(feature, preset.gatewayModelId)) {
    return Response.json(
      {
        error: `"${preset.name}" (${preset.gatewayModelId}) isn't on the safety-reviewed allowlist for ${feature} — see SAFETY_REVIEWED_MODEL_IDS in packages/ai/src/model-safety.ts. Point this feature at an allowlisted preset instead.`,
      },
      { status: 400 },
    );
  }

  try {
    await prisma.featureModelAssignment.upsert({
      where: { feature },
      create: { feature, presetId },
      update: { presetId },
    });

    await refreshFeaturePresetCache();
    return Response.json({ success: true });
  } catch (error) {
    console.error("Error updating feature assignment:", error);
    return Response.json({ error: "Failed to update assignment" }, { status: 500 });
  }
}
