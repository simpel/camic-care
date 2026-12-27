import { describe, expect, it } from "vitest";
import {
  INTAKE_TOPICS,
  REQUIRED_INTAKE_TOPIC_SLUGS,
  findIntakeTopic,
  isIntakeComplete,
  remainingIntakeTopics,
} from "./intake-topics";

describe("the vocabulary itself", () => {
  it("has unique slugs", () => {
    const slugs = INTAKE_TOPICS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  // Safety is the one topic a first conversation must not be able to skip —
  // the whole reason completion is gated rather than left to the model's
  // judgment about whether it's learned enough.
  it("requires the safety topic", () => {
    expect(REQUIRED_INTAKE_TOPIC_SLUGS).toContain("risk");
  });
});

describe("isIntakeComplete", () => {
  it("is false for a brand-new profile", () => {
    expect(isIntakeComplete([])).toBe(false);
  });

  it("is false while any required topic is missing", () => {
    const allButOne = REQUIRED_INTAKE_TOPIC_SLUGS.slice(1);
    expect(isIntakeComplete(allButOne)).toBe(false);
  });

  it("is true once every required topic is covered", () => {
    expect(isIntakeComplete(REQUIRED_INTAKE_TOPIC_SLUGS)).toBe(true);
  });

  it("does not need the optional topics", () => {
    const optional = INTAKE_TOPICS.filter((t) => !t.required).map((t) => t.slug);
    expect(isIntakeComplete(REQUIRED_INTAKE_TOPIC_SLUGS)).toBe(true);
    expect(isIntakeComplete(optional)).toBe(false);
  });

  // A note left behind by a since-removed topic must not stand in for one of
  // today's requirements.
  it("ignores unknown slugs", () => {
    expect(isIntakeComplete(["not-a-topic", "also-not-one"])).toBe(false);
  });
});

describe("remainingIntakeTopics", () => {
  it("returns everything for an untouched intake, in interview order", () => {
    expect(remainingIntakeTopics([]).map((t) => t.slug)).toEqual(
      INTAKE_TOPICS.map((t) => t.slug),
    );
  });

  it("drops what has been covered and keeps the rest in order", () => {
    const remaining = remainingIntakeTopics(["presenting", "risk"]);
    expect(remaining.map((t) => t.slug)).not.toContain("presenting");
    expect(remaining.map((t) => t.slug)).not.toContain("risk");
    expect(remaining[0]?.slug).toBe("history");
  });

  it("is empty once every topic is covered", () => {
    expect(remainingIntakeTopics(INTAKE_TOPICS.map((t) => t.slug))).toEqual([]);
  });
});

describe("findIntakeTopic", () => {
  it("resolves a known slug", () => {
    expect(findIntakeTopic("goals")?.label).toBe("What you're hoping for");
  });

  it("returns undefined rather than throwing on an orphaned note's slug", () => {
    expect(findIntakeTopic("removed-topic")).toBeUndefined();
  });
});
