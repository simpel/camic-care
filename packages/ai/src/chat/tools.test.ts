import { describe, expect, it, vi } from "vitest";
import { buildChatTools } from "./tools";

vi.mock(import("@repo/db/queries"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    searchTechniques: vi.fn(),
    getTechnique: vi.fn(),
    listUnifiedSessions: vi.fn(),
    getUnifiedSession: vi.fn(),
    analyzeSessions: vi.fn(),
    saveMoodCheckin: vi.fn(),
    saveThreadSummary: vi.fn(),
    listConversationSummaries: vi.fn(),
    saveGoal: vi.fn(),
    listGoals: vi.fn(),
    deleteGoal: vi.fn(),
    updateGoalStatus: vi.fn(),
    completeSessionThread: vi.fn(),
    appendSessionCompletionNotice: vi.fn(),
    listRecentCheckins: vi.fn(),
    getCheckinTrend: vi.fn(),
    listNarrativeReports: vi.fn(),
    saveProfileFacts: vi.fn(),
    saveIntakeNote: vi.fn(),
    getCoveredIntakeTopics: vi.fn(),
    completeIntake: vi.fn(),
    getSubscriptionWithTier: vi.fn(),
    listExercisesForTechnique: vi.fn(),
    listAllExercises: vi.fn(),
    saveExerciseSubmission: vi.fn(),
  };
});

vi.mock("@repo/billing", () => ({
  getEntitlements: vi.fn(),
}));

vi.mock("../technique-embedding", () => ({
  embedQuery: vi.fn(),
}));

vi.mock("../insights/get-insight", () => ({
  getCachedInsightWithMeta: vi.fn(),
}));

import type { TechniqueSearchPolicy } from "@repo/db/queries";

const mockSearchPolicy: TechniqueSearchPolicy = {
  minMatchSimilarity: 0.5,
  maxResults: 5,
  useUnreviewedCues: false,
  proactiveTierFloor: "freely",
};

describe("buildChatTools", () => {
  it("builds main thread tools with no undefined values", () => {
    const tools = buildChatTools({
      userId: "user_1",
      profileId: "prof_1",
      threadId: "thread_1",
      threadSlug: "thread-1",
      threadKind: "main",
      intakeOpen: true,
      searchPolicy: mockSearchPolicy,
      defer: vi.fn(),
    });

    const entries = Object.entries(tools);
    expect(entries.length).toBeGreaterThan(0);

    for (const [name, toolInstance] of entries) {
      expect(toolInstance, `tool "${name}" must be defined`).toBeDefined();
      expect(toolInstance).toHaveProperty("description");
      expect(toolInstance).toHaveProperty("execute");
    }

    expect(tools.exercise_present).toBeDefined();
    expect(tools.exercise_save).toBeDefined();
    expect(tools.techniques_search).toBeDefined();
    expect(tools.skill_complete).toBeDefined();
    expect(tools.distress_rating).toBeDefined();
  });

  it("builds unified chat tools with all inline skill capabilities", () => {
    const tools = buildChatTools({
      userId: "user_1",
      profileId: "prof_1",
      threadId: "thread_1",
      threadSlug: "thread-1",
      threadKind: "main",
      searchPolicy: mockSearchPolicy,
      defer: vi.fn(),
    });

    const entries = Object.entries(tools);
    expect(entries.length).toBeGreaterThan(15);

    for (const [name, toolInstance] of entries) {
      expect(toolInstance, `tool "${name}" must be defined`).toBeDefined();
      expect(toolInstance).toHaveProperty("description");
      expect(toolInstance).toHaveProperty("execute");
    }

    expect(tools.present_choices).toBeDefined();
    expect(tools.exercise_present).toBeDefined();
    expect(tools.exercise_save).toBeDefined();
    expect(tools.distress_rating).toBeDefined();
    expect(tools.skill_complete).toBeDefined();
    expect(tools.session_complete).toBeDefined();
    expect(tools.techniques_search).toBeDefined();
    expect(tools.profile_save).toBeDefined();
    expect(tools.checkins_save).toBeDefined();
  });
});
