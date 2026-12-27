import { beforeEach, describe, expect, it, vi } from "vitest";

const setLearningEnabled = vi.fn();
const refreshDecisionConfig = vi.fn(async () => {});
const requireAdmin = vi.fn(async () => ({ user: { id: "admin_1", role: "admin" } }));

vi.mock("@repo/db/queries", () => ({
  setLearningEnabled,
}));

vi.mock("@repo/ai", () => ({
  refreshDecisionConfig,
}));

vi.mock("@/lib/require-admin", () => ({
  requireAdmin,
}));

const { POST } = await import("@/app/api/admin/policy/learning/route");

function request(body: unknown) {
  return new Request("https://example.com/api/admin/policy/learning", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

describe("POST /api/admin/policy/learning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdmin.mockResolvedValue({ user: { id: "admin_1", role: "admin" } });
    setLearningEnabled.mockResolvedValue({
      id: "default",
      version: 2,
      learningEnabled: true,
    });
  });

  it("refuses callers that are not admins with 403", async () => {
    requireAdmin.mockRejectedValueOnce(new Error("Forbidden"));

    const response = await POST(request({ enabled: true }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
    expect(setLearningEnabled).not.toHaveBeenCalled();
    expect(refreshDecisionConfig).not.toHaveBeenCalled();
  });

  it("rejects non-JSON or invalid request bodies with 400", async () => {
    const invalidJsonReq = new Request("https://example.com/api/admin/policy/learning", {
      method: "POST",
      body: "{ not-json",
      headers: { "Content-Type": "application/json" },
    });
    const res1 = await POST(invalidJsonReq);
    expect(res1.status).toBe(400);
    expect(await res1.json()).toEqual({ error: "Invalid JSON body" });

    const res2 = await POST(request({ enabled: "true" }));
    expect(res2.status).toBe(400);
    expect(await res2.json()).toEqual({ error: "enabled (boolean) is required" });
  });

  it("updates policy config and refreshes the in-process cache when valid", async () => {
    const response = await POST(request({ enabled: true }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      learningEnabled: true,
      version: 2,
    });
    expect(setLearningEnabled).toHaveBeenCalledWith(true, "admin_1");
    expect(refreshDecisionConfig).toHaveBeenCalledTimes(1);
  });

  it("supports disabling learning", async () => {
    setLearningEnabled.mockResolvedValueOnce({
      id: "default",
      version: 3,
      learningEnabled: false,
    });

    const response = await POST(request({ enabled: false }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      learningEnabled: false,
      version: 3,
    });
    expect(setLearningEnabled).toHaveBeenCalledWith(false, "admin_1");
    expect(refreshDecisionConfig).toHaveBeenCalledTimes(1);
  });
});
