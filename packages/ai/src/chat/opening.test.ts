import { beforeEach, describe, expect, it, vi } from "vitest";

const listConversationSummaries = vi.fn();
const getCheckinStreak = vi.fn();
const getCachedInsight = vi.fn();
const topRecommendedTechniques = vi.fn();
const findResumableSession = vi.fn();

vi.mock("@repo/db/queries", () => ({
  listConversationSummaries,
  getCheckinStreak,
  findResumableSession,
}));
vi.mock("../insights", () => ({ getCachedInsight, topRecommendedTechniques }));

const { getOpening } = await import("./opening");

/** No history at all: no cached insights, no sessions, no streak. */
function emptyState() {
  getCachedInsight.mockResolvedValue(null);
  listConversationSummaries.mockResolvedValue([]);
  getCheckinStreak.mockResolvedValue({ current: 0 });
  topRecommendedTechniques.mockReturnValue([]);
  findResumableSession.mockResolvedValue(null);
}

beforeEach(() => {
  vi.clearAllMocks();
  emptyState();
});

describe("getOpening", () => {
  it("offers the standing quick starts even with nothing to say", async () => {
    const opening = await getOpening("user_1");

    expect(opening.lines).toEqual([]);
    expect(opening.options).toEqual(["Log how I'm feeling", "Suggest a technique"]);
  });

  it("leads with continuity when a recent session exists", async () => {
    listConversationSummaries.mockResolvedValue([
      { title: "Travelling home tomorrow", createdAt: new Date() },
    ]);

    const opening = await getOpening("user_1");

    expect(opening.lines[0]).toBe("Last time we talked about Travelling home tomorrow.");
    expect(opening.options[0]).toBe("Pick up from last time");
  });

  /** A session older than the recency window isn't worth calling back to, so
   * neither is a button offering to continue it. */
  it("ignores a stale session", async () => {
    listConversationSummaries.mockResolvedValue([
      { title: "A tense week at work", createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
    ]);

    const opening = await getOpening("user_1");

    expect(opening.lines).toEqual([]);
    expect(opening.options).not.toContain("Pick up from last time");
  });

  it("names the recommended technique in a button instead of offering to find one", async () => {
    getCachedInsight.mockImplementation(async (_userId: string, kind: string) =>
      kind === "effectiveness" ? { techniques: [] } : null,
    );
    topRecommendedTechniques.mockReturnValue([{ name: "Box breathing" }]);

    const opening = await getOpening("user_1");

    expect(opening.options).toContain("Try Box breathing");
    expect(opening.options).not.toContain("Suggest a technique");
  });

  /** Buttons are a shortcut, not a menu — three is the cap however many
   * signals happen to line up at once. */
  it("never offers more than three options", async () => {
    listConversationSummaries.mockResolvedValue([
      { title: "Travelling home tomorrow", createdAt: new Date() },
    ]);
    getCachedInsight.mockImplementation(async (_userId: string, kind: string) =>
      kind === "effectiveness" ? { techniques: [] } : null,
    );
    topRecommendedTechniques.mockReturnValue([{ name: "Box breathing" }]);

    const opening = await getOpening("user_1");

    expect(opening.options).toHaveLength(3);
  });

  /** A line that loses out to the two-line cap takes its button with it —
   * "Try Box breathing" under a greeting that never mentioned the technique
   * reads like the app lost its train of thought. */
  it("drops a button whose line didn't make the cut", async () => {
    listConversationSummaries.mockResolvedValue([
      { title: "Travelling home tomorrow", createdAt: new Date() },
    ]);
    getCheckinStreak.mockResolvedValue({ current: 7 });
    getCachedInsight.mockImplementation(async (_userId: string, kind: string) =>
      kind === "effectiveness" ? { techniques: [] } : null,
    );
    topRecommendedTechniques.mockReturnValue([{ name: "Box breathing" }]);

    const opening = await getOpening("user_1");

    // Continuity + streak fill both lines, so the technique line never shows.
    expect(opening.lines).toHaveLength(2);
    expect(opening.lines.join(" ")).not.toContain("Box breathing");
    expect(opening.options).not.toContain("Try Box breathing");
    expect(opening.options).toContain("Suggest a technique");
  });

  /** An active early warning is the one signal strong enough to stand alone,
   * and its options stay deliberately soft. */
  it("returns the early warning alone, with a way in", async () => {
    getCachedInsight.mockImplementation(async (_userId: string, kind: string) =>
      kind === "patterns"
        ? { earlyWarning: { active: true, message: "Your mood has been trending lower." } }
        : null,
    );
    listConversationSummaries.mockResolvedValue([
      { title: "Travelling home tomorrow", createdAt: new Date() },
    ]);

    const opening = await getOpening("user_1");

    expect(opening.lines).toEqual(["Your mood has been trending lower."]);
    expect(opening.options[0]).toBe("Talk it through");
    expect(opening.options).not.toContain("Pick up from last time");
  });

  /** An unfinished session is offered on every landing (#101/#102) — it's
   * carried separately from the lines/options, since the surface draws it as
   * its own resume row rather than as one of the two greeting lines. */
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
    // The row says it — the greeting's own two lines stay about everything
    // else, so the offer never costs a line it would otherwise have used.
    expect(opening.lines).toEqual([]);
  });

  /** Even the one signal that stands alone doesn't swallow the resume offer:
   * the session is still open either way. */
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

    expect(opening.lines).toHaveLength(1);
    expect(opening.resume?.techniqueName).toBe("Box breathing");
  });

  it("has no resume offer when nothing is unfinished", async () => {
    const opening = await getOpening("user_1");

    expect(opening.resume).toBeNull();
  });
});
