import { beforeEach, describe, expect, it, vi } from "vitest";
import { componentsIn, replyToPlainText } from "./openui";

const db = {
  getCheckinTrend: vi.fn(),
  getHomeOpening: vi.fn(),
  getIntakeState: vi.fn(),
  getOpeningSourceKey: vi.fn(),
  listGoals: vi.fn(),
  listPracticeSessions: vi.fn(),
  recordOpeningInThread: vi.fn(),
  saveHomeOpening: vi.fn(),
};
const getCachedInsight = vi.fn();
const runGenerateObject = vi.fn();
class FakeUsageLimitError extends Error {}

vi.mock("@repo/db/queries", () => db);
vi.mock("@repo/billing", () => ({ UsageLimitError: FakeUsageLimitError }));
vi.mock("../insights", () => ({ getCachedInsight }));
vi.mock("../run-llm", () => ({ runGenerateObject }));

const { getOpening, recordOpening, INTAKE_OPENING } = await import("./opening");

const trend = (over = {}) => ({
  windowDays: 14,
  checkinCount: 6,
  averageRating: 6,
  priorAverageRating: 5,
  delta: 1,
  trend: "up",
  points: [],
  ...over,
});
const weekday = (averages: number[], checkinCount = 4) =>
  averages.map((avgRating, day) => ({ weekday: day, avgRating, checkinCount }));
const patterns = (over = {}) => ({
  weekday: [],
  earlyWarning: null,
  tagCorrelations: [],
  ...over,
});
const written = {
  message: "It's been lighter lately. Sundays still look heavy. What happens on Sundays?",
  starters: ["I dread Monday", "Nothing really", "Something else"],
};

function stubPatterns(value: unknown) {
  getCachedInsight.mockImplementation(async (_u: string, kind: string) =>
    kind === "patterns" ? value : null,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  db.getCheckinTrend.mockResolvedValue(trend());
  db.getHomeOpening.mockResolvedValue(null);
  db.getIntakeState.mockResolvedValue({ status: "complete", notes: [{ topic: "presenting" }] });
  db.getOpeningSourceKey.mockResolvedValue("c1:s1");
  db.listGoals.mockResolvedValue([]);
  db.listPracticeSessions.mockResolvedValue([]);
  stubPatterns(patterns());
  runGenerateObject.mockResolvedValue(written);
});

describe("getOpening", () => {
  it("shows what the model wrote, with the chart and the starters", async () => {
    const opening = await getOpening("u");
    expect(replyToPlainText(opening)).toContain("What happens on Sundays?");
    expect(componentsIn(opening)).toEqual(["Reply", "Text", "MoodTrend", "Choices"]);
    expect(db.saveHomeOpening).toHaveBeenCalledWith("u", expect.objectContaining({ generated: true }));
  });

  // Ratings by date next to anything else by date get told as cause and effect.
  it("hands the model statements, never dates or ratings", async () => {
    stubPatterns(patterns({ weekday: weekday([4, 6, 6, 6, 6, 6, 6]) }));
    await getOpening("u");
    const { prompt } = runGenerateObject.mock.calls.at(-1)![0] as { prompt: string };
    expect(JSON.parse(prompt).noticed).toContain("Their mood tends to be lower on Sundays.");
    expect(prompt).not.toMatch(/\d/);
  });

  // The opening starts a conversation; offers are the policy's to make.
  it("never contains a session suggestion", async () => {
    expect(componentsIn(await getOpening("u"))).not.toContain("SessionSuggestion");
  });

  it("is reused for the rest of the day, without a model call", async () => {
    await getOpening("u");
    db.getHomeOpening.mockResolvedValue(db.saveHomeOpening.mock.calls[0]![1]);
    runGenerateObject.mockClear();

    expect(replyToPlainText(await getOpening("u"))).toContain("What happens on Sundays?");
    expect(runGenerateObject).not.toHaveBeenCalled();
  });

  it("is rewritten when there is something new to say", async () => {
    await getOpening("u");
    db.getHomeOpening.mockResolvedValue(db.saveHomeOpening.mock.calls[0]![1]);
    db.getOpeningSourceKey.mockResolvedValue("c2:s1");
    runGenerateObject.mockClear();

    await getOpening("u");
    expect(runGenerateObject).toHaveBeenCalledOnce();
  });

  it("falls back quietly when out of credits, and tries again next visit", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    runGenerateObject.mockRejectedValue(new FakeUsageLimitError());

    expect(replyToPlainText(await getOpening("u"))).toContain("climbing");
    expect(error).not.toHaveBeenCalled();

    db.getHomeOpening.mockResolvedValue(db.saveHomeOpening.mock.calls[0]![1]);
    runGenerateObject.mockResolvedValue(written);
    expect(replyToPlainText(await getOpening("u"))).toContain("Sundays");
  });

  it("names a low day in the template only when the numbers support it", async () => {
    runGenerateObject.mockRejectedValue(new FakeUsageLimitError());

    stubPatterns(patterns({ weekday: weekday([4, 6, 6, 6, 6, 6, 6]) }));
    expect(replyToPlainText(await getOpening("u"))).toContain("Sundays");

    stubPatterns(patterns({ weekday: weekday([4, 6, 6, 6, 6, 6, 6], 1) }));
    expect(replyToPlainText(await getOpening("u"))).not.toContain("Sundays");
  });

  it("spends nothing and draws no chart when there is no history", async () => {
    db.getCheckinTrend.mockResolvedValue(trend({ checkinCount: 0, trend: "new" }));
    const opening = await getOpening("u");
    expect(runGenerateObject).not.toHaveBeenCalled();
    expect(componentsIn(opening)).not.toContain("MoodTrend");
  });

  it("shows a dip in its own words, without a model call", async () => {
    stubPatterns(patterns({ earlyWarning: { active: true, message: "Lower than last week." } }));
    expect(replyToPlainText(await getOpening("u"))).toContain("Lower than last week.");
    expect(runGenerateObject).not.toHaveBeenCalled();
  });

  it("greets a new account by asking about them, ahead of anything else", async () => {
    db.getIntakeState.mockResolvedValue({ status: "not_started", notes: [] });
    stubPatterns(patterns({ earlyWarning: { active: true, message: "Lower." } }));
    expect(replyToPlainText(await getOpening("u"))).toBe(INTAKE_OPENING);
    expect(runGenerateObject).not.toHaveBeenCalled();
  });

  it("still opens when it can't be stored", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.saveHomeOpening.mockRejectedValue(new Error("db"));
    expect(replyToPlainText(await getOpening("u"))).toContain("Sundays");
  });
});

describe("recordOpening", () => {
  it("stores our own copy, keyed on the reply", async () => {
    db.getHomeOpening.mockResolvedValue({ content: { ...written, showTrend: false } });
    const message = await recordOpening("u", "t1", "m1");
    expect(message).toMatchObject({ id: "opening-m1", role: "assistant" });
    expect(db.recordOpeningInThread).toHaveBeenCalledWith(
      expect.objectContaining({ threadId: "t1", id: "opening-m1" }),
    );
  });

  it("does nothing when there is no opening to store", async () => {
    db.getHomeOpening.mockResolvedValue(null);
    expect(await recordOpening("u", "t1", "m1")).toBeNull();
    expect(db.recordOpeningInThread).not.toHaveBeenCalled();
  });
});
