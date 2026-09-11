import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteGoal = vi.fn();
const checkAppAccess = vi.fn();

vi.mock("@repo/db/queries", () => ({
  deleteGoal,
}));

vi.mock("@/lib/require-app-access", () => ({
  checkAppAccess,
}));

const { deleteGoalAction } = await import("./goals");

beforeEach(() => {
  vi.clearAllMocks();
  checkAppAccess.mockResolvedValue({
    status: "ok",
    session: { user: { id: "user_1" } },
  });
});

describe("deleteGoalAction", () => {
  it("returns unauthorized when user has no access", async () => {
    checkAppAccess.mockResolvedValue({ status: "no-session" });

    const result = await deleteGoalAction("goal_1");
    expect(result).toEqual({ ok: false, error: "unauthorized" });
    expect(deleteGoal).not.toHaveBeenCalled();
  });

  it("returns error when goal is not found or not owned by user", async () => {
    deleteGoal.mockResolvedValue(false);

    const result = await deleteGoalAction("goal_1");
    expect(deleteGoal).toHaveBeenCalledWith("user_1", "goal_1");
    expect(result).toEqual({ ok: false, error: "Goal not found" });
  });

  it("deletes the goal successfully", async () => {
    deleteGoal.mockResolvedValue(true);

    const result = await deleteGoalAction("goal_1");
    expect(deleteGoal).toHaveBeenCalledWith("user_1", "goal_1");
    expect(result).toEqual({ ok: true });
  });
});
