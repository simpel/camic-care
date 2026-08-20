import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `POST /api/chat/actions` is the one path that turns a quick-action tap into
 * a persisted main-thread row, so the two things worth pinning down are the
 * ones a client could otherwise dictate: which actions exist, and where the
 * card's data comes from. `toolType` arrives off the wire and becomes a
 * persisted part type, and the output is read back by later turns — so an
 * unknown action must be refused outright, and the output must always be the
 * route's own read rather than anything the caller sent.
 *
 * Also covers the boundary flag (`newTopic` → `topicShift`), which is the
 * whole reason a card tapped on `/` can open a topic at all: there was no row
 * to mark before this route existed.
 */

const appendMainThreadAction = vi.fn();
const listGoals = vi.fn();
const listUnifiedSessions = vi.fn();
const getCachedInsightWithMeta = vi.fn();
const checkAppAccess = vi.fn();

vi.mock("@repo/db/queries", () => ({
  appendMainThreadAction,
  listGoals,
  listUnifiedSessions,
  MAX_UNIFIED_SESSIONS: 200,
  MIN_MOOD_RATING: 1,
  MAX_MOOD_RATING: 10,
}));
vi.mock("@repo/ai/insights", () => ({ getCachedInsightWithMeta }));
vi.mock("@/lib/require-app-access", () => ({ checkAppAccess }));

const { POST } = await import("@/app/api/chat/actions/route");

function request(body: unknown) {
  return new Request("https://example.com/api/chat/actions", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  checkAppAccess.mockResolvedValue({ status: "ok", session: { user: { id: "user_1" } } });
  appendMainThreadAction.mockImplementation(async (_userId, { id }: { id: string }) => ({
    id,
    threadId: "thread_1",
  }));
  listGoals.mockResolvedValue([]);
  listUnifiedSessions.mockResolvedValue([]);
  getCachedInsightWithMeta.mockResolvedValue(null);
});

describe("POST /api/chat/actions", () => {
  it("401s without app access, and writes nothing", async () => {
    checkAppAccess.mockResolvedValue({ status: "no-session" });

    const res = await POST(request({ id: "direct-1", toolType: "tool-goals_list" }));

    expect(res.status).toBe(401);
    expect(appendMainThreadAction).not.toHaveBeenCalled();
  });

  it("refuses a toolType that isn't a known action", async () => {
    const res = await POST(request({ id: "direct-1", toolType: "tool-checkins_save" }));

    expect(res.status).toBe(400);
    expect(appendMainThreadAction).not.toHaveBeenCalled();
  });

  // Prototype-chain keys must not resolve to a handler — `Object.hasOwn` is
  // what stops `{"toolType": "constructor"}` from finding one.
  it("refuses an inherited object key as a toolType", async () => {
    const res = await POST(request({ id: "direct-1", toolType: "constructor" }));

    expect(res.status).toBe(400);
    expect(appendMainThreadAction).not.toHaveBeenCalled();
  });

  it("refuses a missing id — the row has to land under the id already on screen", async () => {
    const res = await POST(request({ toolType: "tool-goals_list" }));

    expect(res.status).toBe(400);
    expect(appendMainThreadAction).not.toHaveBeenCalled();
  });

  it("ignores any output the caller sends and returns its own read", async () => {
    listGoals.mockResolvedValue([
      {
        id: "goal_1",
        label: "Sleep before midnight",
        status: "progressing",
        firstMentioned: new Date("2026-08-01T10:00:00Z"),
        lastMentioned: new Date("2026-08-10T10:00:00Z"),
        createdAt: new Date("2026-08-01T10:00:00Z"),
      },
    ]);

    const res = await POST(
      request({
        id: "direct-1",
        toolType: "tool-goals_list",
        output: { goals: [{ id: "spoofed", label: "Not a real goal" }] },
      }),
    );
    const body = (await res.json()) as { output: { goals: { id: string }[] } };

    expect(res.status).toBe(200);
    expect(body.output.goals).toHaveLength(1);
    expect(body.output.goals[0]!.id).toBe("goal_1");
    expect(appendMainThreadAction.mock.calls[0]![1].output).toEqual(body.output);
  });

  it("persists the mood scale too, though it reads nothing", async () => {
    const res = await POST(request({ id: "direct-1", toolType: "tool-request_mood_rating" }));

    expect(res.status).toBe(200);
    expect(appendMainThreadAction).toHaveBeenCalledTimes(1);
    expect(appendMainThreadAction.mock.calls[0]![1]).toMatchObject({
      toolType: "tool-request_mood_rating",
      topicShift: false,
    });
  });

  it("marks the row as a topic boundary when the tap came from /", async () => {
    await POST(request({ id: "direct-1", toolType: "tool-goals_list", newTopic: true }));

    expect(appendMainThreadAction.mock.calls[0]![1].topicShift).toBe(true);
  });

  it("only accepts a literal true for newTopic", async () => {
    await POST(request({ id: "direct-1", toolType: "tool-goals_list", newTopic: "yes" }));

    expect(appendMainThreadAction.mock.calls[0]![1].topicShift).toBe(false);
  });

  // The user tapped for data and the data is in hand; a failed write costs
  // them the transcript record, not the card.
  it("still answers when recording the action fails", async () => {
    appendMainThreadAction.mockRejectedValue(new Error("db down"));

    const res = await POST(request({ id: "direct-1", toolType: "tool-goals_list" }));

    expect(res.status).toBe(200);
    expect((await res.json()).output).toEqual({ goals: [] });
  });

  it("500s when the action's own read fails, without persisting a broken card", async () => {
    listGoals.mockRejectedValue(new Error("db down"));

    const res = await POST(request({ id: "direct-1", toolType: "tool-goals_list" }));

    expect(res.status).toBe(500);
    expect(appendMainThreadAction).not.toHaveBeenCalled();
  });
});
