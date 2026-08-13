import { describe, expect, it } from "vitest";
import { GATED_FEATURES, SAFETY_REVIEWED_MODEL_IDS, isSafetyReviewedModel } from "./model-safety";
import type { Feature } from "./models";

// No @repo/db mock needed — model-safety.ts is deliberately Prisma-free (see
// its file doc comment) so it stays importable from a client component.

describe("GATED_FEATURES", () => {
  it("gates chat", () => {
    expect(GATED_FEATURES.has("chat")).toBe(true);
  });

  it("leaves extraction-tier features ungated", () => {
    const ungated: Feature[] = [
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
    ];
    for (const feature of ungated) {
      expect(GATED_FEATURES.has(feature)).toBe(false);
    }
  });
});

describe("isSafetyReviewedModel", () => {
  it("accepts an allowlisted model for a gated feature", () => {
    expect(isSafetyReviewedModel("chat", "openai/gpt-5-mini")).toBe(true);
    expect(isSafetyReviewedModel("chat", "openai/gpt-5")).toBe(true);
    expect(isSafetyReviewedModel("chat", "anthropic/claude-sonnet-4.5")).toBe(true);
  });

  it("rejects a non-allowlisted model for a gated feature", () => {
    expect(isSafetyReviewedModel("chat", "amazon/nova-micro")).toBe(false);
    expect(isSafetyReviewedModel("chat", "openai/gpt-5-nano")).toBe(false);
    expect(isSafetyReviewedModel("chat", "some/unreviewed-model")).toBe(false);
  });

  it("leaves a non-gated feature unaffected regardless of model", () => {
    expect(isSafetyReviewedModel("insight_themes", "amazon/nova-micro")).toBe(true);
    expect(isSafetyReviewedModel("summary", "some/unreviewed-model")).toBe(true);
    expect(isSafetyReviewedModel("report", "openai/gpt-5-mini")).toBe(true);
  });

  it("every allowlisted id is a plain string the routing layer can compare directly", () => {
    for (const id of SAFETY_REVIEWED_MODEL_IDS) {
      expect(typeof id).toBe("string");
      expect(id.length).toBeGreaterThan(0);
    }
  });
});
