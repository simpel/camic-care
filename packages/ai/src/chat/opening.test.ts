import { beforeEach, describe, expect, it, vi } from "vitest";

const findResumableSession = vi.fn();
const getCheckinTrend = vi.fn();
const getCachedInsight = vi.fn();
const getIntakeState = vi.fn();
const runGenerateObject = vi.fn();

class FakeUsageLimitError extends Error {}

vi.mock("@repo/db/queries", () => ({
  findResumableSession,
  getCheckinTrend,
  getIntakeState,
}));
vi.mock("@repo/billing", () => ({ UsageLimitError: FakeUsageLimitError }));
vi.mock("../insights", () => ({ getCachedInsight }));
vi.mock("../run-llm", () => ({ runGenerateObject }));

const { getOpening, INTAKE_OPENING } = await import("./opening");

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
  // Default to an intake that's already been done: the greeting's other
  // branches only exist for someone the app already knows.
  getIntakeState.mockResolvedValue({ status: "complete", notes: [{ topic: "presenting" }] });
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

describe("a brand-new account", () => {
	it("is greeted with the intake opening", async () => {
		getIntakeState.mockResolvedValue({ status: "not_started", notes: [] });

		const opening = await getOpening("user-1");

		expect(opening.sentence).toBe(INTAKE_OPENING);
	});

	// There is nothing to reflect on before anyone has said anything, and the
	// greeting is the one place a new account has no reason to be spending a
	// model call.
	it("costs no model call", async () => {
		getIntakeState.mockResolvedValue({ status: "not_started", notes: [] });

		await getOpening("user-1");

		expect(runGenerateObject).not.toHaveBeenCalled();
	});

	// An early warning can't exist yet for someone with no history, but the
	// ordering matters if one ever did: being told about a worrying pattern
	// before being asked your name would be backwards.
	it("takes precedence over an early warning", async () => {
		getIntakeState.mockResolvedValue({ status: "not_started", notes: [] });
		getCachedInsight.mockResolvedValue({
			earlyWarning: { active: true, message: "Things look like they've dipped." },
		});

		const opening = await getOpening("user-1");

		expect(opening.sentence).toBe(INTAKE_OPENING);
	});
});

describe("an intake that was started and abandoned", () => {
	// Someone who told us one thing and left shouldn't be greeted as a
	// stranger on the way back in — the intake brief resumes them mid-list,
	// and the greeting shouldn't contradict that by starting over.
	it("is not greeted as a new account", async () => {
		getIntakeState.mockResolvedValue({
			status: "in_progress",
			notes: [{ topic: "presenting" }],
		});
		runGenerateObject.mockResolvedValue({ line: "Good to see you again" });

		const opening = await getOpening("user-1");

		expect(opening.sentence).not.toBe(INTAKE_OPENING);
	});
});
