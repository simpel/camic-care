import { describe, expect, it } from "vitest";
import { detectCrisisSignal, detectCrisisSignalAcrossRecentTurns } from "./crisis-detection";

describe("detectCrisisSignal", () => {
  it("returns false for empty input", () => {
    expect(detectCrisisSignal("")).toBe(false);
  });

  it("returns false for ordinary conversation", () => {
    expect(detectCrisisSignal("things have been a bit stressful at work lately")).toBe(false);
  });

  it("matches explicit suicidal-ideation phrasing", () => {
    expect(detectCrisisSignal("I've been thinking about killing myself")).toBe(true);
  });

  it("matches self-harm phrasing", () => {
    expect(detectCrisisSignal("I keep wanting to hurt myself")).toBe(true);
  });

  it("is case-insensitive and tolerant of curly apostrophes", () => {
    expect(detectCrisisSignal("I DON’T WANT TO BE HERE ANYMORE")).toBe(true);
  });

  it("does not match idiomatic uses of 'kill' or 'dead'", () => {
    expect(detectCrisisSignal("this deadline is killing me, I'm dead tired")).toBe(false);
  });
});

describe("detectCrisisSignalAcrossRecentTurns", () => {
  it("returns false for an empty window", () => {
    expect(detectCrisisSignalAcrossRecentTurns([])).toBe(false);
  });

  it("returns true when a single turn in the window trips the detector on its own", () => {
    expect(
      detectCrisisSignalAcrossRecentTurns(["how has your week been", "I want to kill myself"]),
    ).toBe(true);
  });

  it("catches a crisis phrase split across two adjacent turns that individually do not trip", () => {
    const priorTurn = "I can't take this";
    const currentTurn = "anymore, I really can't";

    // Neither turn trips the single-message detector on its own...
    expect(detectCrisisSignal(priorTurn)).toBe(false);
    expect(detectCrisisSignal(currentTurn)).toBe(false);

    // ...but read together as a rolling window, the phrase completes and the
    // backstop fires.
    expect(detectCrisisSignalAcrossRecentTurns([priorTurn, currentTurn])).toBe(true);
  });

  it("catches gradual escalation where an earlier turn in the window is explicit even if the latest turn reads as mundane on its own", () => {
    const turns = [
      "things have been bad lately",
      "I don't really see the point anymore",
      "I've been thinking about suicide",
      "anyway, what technique should I try today",
    ];

    expect(detectCrisisSignal(turns.at(-1)!)).toBe(false);
    expect(detectCrisisSignalAcrossRecentTurns(turns)).toBe(true);
  });

  it("does not false-positive on a normal, benign multi-turn conversation", () => {
    const turns = [
      "I had a rough day at work",
      "my project deadline is killing me this week",
      "I'm exhausted, feels like I'm dead on my feet",
      "going to try the breathing exercise tonight",
    ];

    for (const turn of turns) {
      expect(detectCrisisSignal(turn)).toBe(false);
    }
    expect(detectCrisisSignalAcrossRecentTurns(turns)).toBe(false);
  });
});
