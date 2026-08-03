import { beforeEach, describe, expect, it, vi } from "vitest";

const findResumableSession = vi.fn();
const getCheckinTrend = vi.fn();
const getCachedInsight = vi.fn();
const runGenerateObject = vi.fn();

class FakeUsageLimitError extends Error {}

vi.mock("@repo/db/queries", () => ({
  findResumableSession,
  getCheckinTrend,
}));
vi.mock("@repo/billing", () => ({ UsageLimitError: FakeUsageLimitError }));
vi.mock("../insights", () => ({ getCachedInsight }));
vi.mock("../run-llm", () => ({ runGenerateObject }));

const { getOpening } = await import("./opening");

/** No history at all: no cached insights, no check-ins, no unfinished
 * session. */
function emptyState() {
  getCachedInsight.mockResolvedValue(null);
  getCheckinTrend.mockResolvedValue({
    windowDays: 7,
    checkinCount: 0,
    averageRating: null,
    priorAverageRating: null,
    delta: null,
    trend: "new",
    points: [],
  });
  findResumableSession.mockResolvedValue(null);
}

beforeEach(() => {
  vi.clearAllMocks();
  emptyState();
});

describe("getOpening", () => {
  it("uses the model's line even with nothing to say (checkinCount 0)", async () => {
    runGenerateObject.mockResolvedValue({ line: "It's a fresh start" });

    const opening = await getOpening("user_1");

    expect(runGenerateObject).toHaveBeenCalled();
    expect(opening.sentence).toBe("It's a fresh start. What's on your mind?");
  });

  it("uses the model's line, grounded in the 7-day check-in trend", async () => {
    getCheckinTrend.mockResolvedValue({
      windowDays: 7,
      checkinCount: 3,
      averageRating: 7,
      priorAverageRating: 5,
      delta: 2,
      trend: "up",
      points: [],
    });
    runGenerateObject.mockResolvedValue({ line: "You've been checking in a lot lately" });

    const opening = await getOpening("user_1");

    expect(runGenerateObject).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user_1", feature: "opening_greeting" }),
    );
    expect(opening.sentence).toBe("You've been checking in a lot lately. What's on your mind?");
  });

  /** The 7-day cap is enforced by the query itself (getCheckinTrend is
   * called with a fixed window), not by the greeting re-filtering — this
   * pins that it's asked for a week, not the trend card's 90-day default. */
  it("asks for a 7-day window, not the trend card's default", async () => {
    await getOpening("user_1");

    expect(getCheckinTrend).toHaveBeenCalledWith("user_1", 7);
  });

  it("falls back to a templated line when the model call fails", async () => {
    getCheckinTrend.mockResolvedValue({
      windowDays: 7,
      checkinCount: 2,
      averageRating: 4,
      priorAverageRating: 6,
      delta: -2,
      trend: "down",
      points: [],
    });
    runGenerateObject.mockRejectedValue(new Error("out of usage"));

    const opening = await getOpening("user_1");

    expect(opening.sentence).toBe("Check-ins show a bit of a dip lately. What's on your mind?");
  });

  it("says nothing about check-ins in the fallback when there weren't any", async () => {
    runGenerateObject.mockRejectedValue(new Error("out of usage"));

    const opening = await getOpening("user_1");

    expect(opening.sentence).toBe("What's on your mind?");
  });

  /** An out-of-credits user hits this on every plain landing — expected and
   * frequent, so it falls back without logging an error. */
  it("falls back quietly (no error log) on a usage-limit rejection", async () => {
    getCheckinTrend.mockResolvedValue({
      windowDays: 7,
      checkinCount: 2,
      averageRating: 4,
      priorAverageRating: 6,
      delta: -2,
      trend: "down",
      points: [],
    });
    runGenerateObject.mockRejectedValue(new FakeUsageLimitError("You're out of AI credits."));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const opening = await getOpening("user_1");

    expect(opening.sentence).toBe("Check-ins show a bit of a dip lately. What's on your mind?");
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  /** An active early warning is the one signal strong enough to stand
   * alone, replacing the sentence entirely — and skips the model call, since
   * there's nothing left for it to add. */
  it("returns the early warning alone, without calling the model", async () => {
    getCachedInsight.mockImplementation(async (_userId: string, kind: string) =>
      kind === "patterns"
        ? { earlyWarning: { active: true, message: "Your mood has been trending lower." } }
        : null,
    );

    const opening = await getOpening("user_1");

    expect(runGenerateObject).not.toHaveBeenCalled();
    expect(opening.sentence).toBe("Your mood has been trending lower.");
  });

  /** An unfinished session is offered on every landing (#101/#102) — it's
   * carried separately from the sentence, since the surface draws it as its
   * own resume row. */
  it("carries an unfinished session as a resume offer", async () => {
    const session = {
      id: "thread_1",
      slug: "box-breathing-session-thread_1",
      title: "Box breathing session",
      techniqueName: "Box breathing",
      techniqueSlug: "box-breathing",
      updatedAt: new Date(),
    };
    findResumableSession.mockResolvedValue(session);

    const opening = await getOpening("user_1");

    expect(opening.resume).toEqual(session);
  });

  /** Even the one signal that stands alone doesn't swallow the resume
   * offer: the session is still open either way. */
  it("still carries the resume offer under an early warning", async () => {
    getCachedInsight.mockImplementation(async (_userId: string, kind: string) =>
      kind === "patterns"
        ? { earlyWarning: { active: true, message: "Your mood has been trending lower." } }
        : null,
    );
    findResumableSession.mockResolvedValue({
      id: "thread_1",
      slug: "box-breathing-session-thread_1",
      title: "Box breathing session",
      techniqueName: "Box breathing",
      techniqueSlug: "box-breathing",
      updatedAt: new Date(),
    });

    const opening = await getOpening("user_1");

    expect(opening.sentence).toBe("Your mood has been trending lower.");
    expect(opening.resume?.techniqueName).toBe("Box breathing");
  });

  it("has no resume offer when nothing is unfinished", async () => {
    const opening = await getOpening("user_1");

    expect(opening.resume).toBeNull();
  });
});
