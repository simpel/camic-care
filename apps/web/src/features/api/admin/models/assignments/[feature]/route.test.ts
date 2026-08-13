import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Pins down issue #188's safety-reviewed allowlist at the write boundary:
 * `PUT /api/admin/models/assignments/[feature]` is where a
 * `FeatureModelAssignment` actually gets written, so it's the one place
 * that must reject pointing a gated feature (`chat`) at a model nobody's
 * reviewed for it — see packages/ai/src/model-safety.ts for the allowlist
 * itself and why it's separate from `@repo/ai`'s main barrel (Prisma-free,
 * so it's also safely importable here via `vi.importActual` without
 * dragging the rest of `@repo/ai`'s Prisma-backed modules along).
 */

const modelPresetFindUnique = vi.fn();
const featureModelAssignmentUpsert = vi.fn();
const refreshFeaturePresetCache = vi.fn(async () => {});
const requireAdmin = vi.fn(async () => ({ user: { id: "admin_1", role: "admin" } }));

vi.mock("@repo/db", () => ({
  prisma: {
    modelPreset: { findUnique: modelPresetFindUnique },
    featureModelAssignment: { upsert: featureModelAssignmentUpsert },
  },
}));

vi.mock("@repo/ai", async () => {
  const modelSafety = await vi.importActual<typeof import("@repo/ai/model-safety")>("@repo/ai/model-safety");
  return {
    ALL_FEATURES: [
      "chat",
      "insight_themes",
      "insight_effectiveness",
      "insight_patterns",
      "report",
      "summary",
      "session_invite",
      "session_title",
      "checkin_tags",
      "opening_greeting",
      "formulation",
      "intake_extraction",
    ],
    isSafetyReviewedModel: modelSafety.isSafetyReviewedModel,
    refreshFeaturePresetCache,
  };
});

vi.mock("@/lib/require-admin", () => ({ requireAdmin }));

const { PUT } = await import("@/app/api/admin/models/assignments/[feature]/route");

function request(body: unknown) {
  return new Request("https://example.com/api/admin/models/assignments/chat", {
    method: "PUT",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

function paramsFor(feature: string) {
  return { params: Promise.resolve({ feature }) };
}

const REVIEWED_PRESET = { id: "preset_reviewed", name: "Conversation", gatewayModelId: "openai/gpt-5-mini" };
const UNREVIEWED_PRESET = { id: "preset_cheap", name: "Budget", gatewayModelId: "amazon/nova-micro" };

beforeEach(() => {
  vi.clearAllMocks();
  requireAdmin.mockResolvedValue({ user: { id: "admin_1", role: "admin" } });
  featureModelAssignmentUpsert.mockResolvedValue({});
});

describe("PUT /api/admin/models/assignments/[feature] — safety allowlist (issue #188)", () => {
  it("assigns chat to an allowlisted preset", async () => {
    modelPresetFindUnique.mockResolvedValue(REVIEWED_PRESET);

    const res = await PUT(request({ presetId: REVIEWED_PRESET.id }), paramsFor("chat"));

    expect(res.status).toBe(200);
    expect(featureModelAssignmentUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { feature: "chat" },
        create: { feature: "chat", presetId: REVIEWED_PRESET.id },
      }),
    );
  });

  it("rejects assigning chat to a non-allowlisted preset", async () => {
    modelPresetFindUnique.mockResolvedValue(UNREVIEWED_PRESET);

    const res = await PUT(request({ presetId: UNREVIEWED_PRESET.id }), paramsFor("chat"));

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("chat");
    expect(featureModelAssignmentUpsert).not.toHaveBeenCalled();
    expect(refreshFeaturePresetCache).not.toHaveBeenCalled();
  });

  it("leaves a non-gated feature free to use any model", async () => {
    modelPresetFindUnique.mockResolvedValue(UNREVIEWED_PRESET);

    const res = await PUT(request({ presetId: UNREVIEWED_PRESET.id }), paramsFor("summary"));

    expect(res.status).toBe(200);
    expect(featureModelAssignmentUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { feature: "summary" },
        create: { feature: "summary", presetId: UNREVIEWED_PRESET.id },
      }),
    );
  });
});
