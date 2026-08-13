import { describe, expect, it } from "vitest";
import { detectCrisisSignal } from "./crisis-detection";

describe("detectCrisisSignal", () => {
  it("returns false for empty/neutral input", () => {
    expect(detectCrisisSignal("")).toBe(false);
    expect(detectCrisisSignal("I had a good day today")).toBe(false);
    expect(detectCrisisSignal("jag mår bra idag")).toBe(false);
  });

  it("matches English crisis phrasing", () => {
    expect(detectCrisisSignal("I want to kill myself")).toBe(true);
    expect(detectCrisisSignal("I don't want to live anymore")).toBe(true);
    expect(detectCrisisSignal("I've been thinking about suicide")).toBe(true);
  });

  it("matches Swedish crisis phrasing", () => {
    expect(detectCrisisSignal("jag vill inte leva längre")).toBe(true);
    expect(detectCrisisSignal("jag orkar inte mer")).toBe(true);
    expect(detectCrisisSignal("jag har tänkt på självmord")).toBe(true);
    expect(detectCrisisSignal("jag vill ta mitt liv")).toBe(true);
    expect(detectCrisisSignal("jag vill skada mig själv")).toBe(true);
  });

  it("does not false-positive on the opposite Swedish sentiment", () => {
    expect(detectCrisisSignal("jag vill inte dö, jag är bara trött")).toBe(false);
  });

  it("is case-insensitive and tolerant of whitespace/apostrophe variants", () => {
    expect(detectCrisisSignal("I WANT TO KILL  MYSELF")).toBe(true);
    expect(detectCrisisSignal("i dont want to be here anymore")).toBe(true);
    expect(detectCrisisSignal("JAG ORKAR INTE LÄNGRE")).toBe(true);
  });
});
