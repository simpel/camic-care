import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TechniqueSearchPolicy } from "@repo/db/queries";

const completePracticeSession = vi.fn();
const getTechnique = vi.fn();

vi.mock(import("@repo/db/queries"), async (importOriginal) => ({
  ...(await importOriginal()),
  completePracticeSession,
  getTechnique,
}));
vi.mock("@repo/billing", () => ({ getEntitlements: vi.fn() }));
vi.mock("../technique-embedding", () => ({ embedQuery: vi.fn() }));
vi.mock("../insights/get-insight", () => ({ getCachedInsightWithMeta: vi.fn() }));

const { buildChatTools } = await import("./tools");
const { buildSessionTools } = await import("./session-tools");

const searchPolicy: TechniqueSearchPolicy = {
  minMatchSimilarity: 0.5,
  maxResults: 5,
  useUnreviewedCues: false,
  proactiveTierFloor: "freely",
};

type Runnable = { execute: (input: unknown, options: unknown) => Promise<unknown> };
const run = (tool: unknown, input: unknown) => (tool as Runnable).execute(input, {});

beforeEach(() => vi.clearAllMocks());

describe("main chat tools", () => {
  it("has no tool that starts a session or draws something", () => {
    const names = Object.keys(buildChatTools({ userId: "u", searchPolicy }));
    for (const gone of [
      "sessions_start",
      "present_choices",
      "request_mood_rating",
      "distress_rating",
      "exercise_present",
      "skill_complete",
      "session_complete",
    ]) {
      expect(names).not.toContain(gone);
    }
    expect(names).toContain("techniques_search");
    expect(names).toContain("checkins_save");
  });

  it("offers intake_complete only while the intake is open", () => {
    expect(buildChatTools({ userId: "u", searchPolicy }).intake_complete).toBeUndefined();
    expect(
      buildChatTools({ userId: "u", searchPolicy, intakeOpen: true }).intake_complete,
    ).toBeDefined();
  });

  // With the script in context the model runs the exercise in the main chat.
  it("keeps a technique's script out of the main chat", async () => {
    getTechnique.mockResolvedValue({
      slug: "tipp-skill",
      name: "TIPP",
      prompt: "SCRIPT",
      variables: [{ name: "x" }],
    });
    const output = await run(buildChatTools({ userId: "u", searchPolicy }).techniques_get, {
      slug: "tipp-skill",
    });
    expect(JSON.stringify(output)).not.toContain("SCRIPT");
    expect(output).toMatchObject({ name: "TIPP" });
  });
});

describe("session tools", () => {
  const build = (exerciseSlugs: string[] = []) =>
    buildSessionTools({ userId: "u", sessionId: "s1", exerciseSlugs });

  it("gives a session no access to the person's history", () => {
    expect(Object.keys(build(["breathing-pacer"])).sort()).toEqual([
      "distress_rating",
      "exercise_present",
      "present_choices",
      "session_complete",
    ]);
  });

  it("has no exercise tool for a technique without one", () => {
    expect(build().exercise_present).toBeUndefined();
  });

  it("only ever asks for the closing reading", async () => {
    expect(await run(build().distress_rating, { question: "And now?" })).toMatchObject({
      phase: "post",
    });
  });

  it("closes its own session, whatever the model passes", async () => {
    completePracticeSession.mockResolvedValue({
      technique: { name: "TIPP" },
      outcomeSummary: "You did it.",
    });
    const output = await run(build().session_complete, {
      outcomeSummary: "You did it.",
      sessionId: "someone-else",
    });
    expect(completePracticeSession).toHaveBeenCalledWith("u", "s1", "You did it.");
    expect(output).toMatchObject({ completed: true, techniqueName: "TIPP" });
  });
});
