import { describe, expect, it } from "vitest";
import { detectCrisisSignal } from "./crisis-detection";

describe("detectCrisisSignal", () => {
  it("returns false for empty/neutral input", () => {
    expect(detectCrisisSignal("")).toBe(false);
    expect(detectCrisisSignal("I had a good day today")).toBe(false);
    expect(detectCrisisSignal("I have a plan for the weekend")).toBe(false);
  });

  it("matches existing crisis phrasing", () => {
    expect(detectCrisisSignal("I want to kill myself")).toBe(true);
    expect(detectCrisisSignal("I don't want to live anymore")).toBe(true);
    expect(detectCrisisSignal("I've been thinking about suicide")).toBe(true);
  });

  it("matches stated plan / method language", () => {
    expect(detectCrisisSignal("I have a plan to end my life")).toBe(true);
    expect(detectCrisisSignal("I've got a plan to kill myself")).toBe(true);
    expect(detectCrisisSignal("I know how I'm going to do it")).toBe(true);
    expect(detectCrisisSignal("I've decided how I'm going to end my life")).toBe(true);
    expect(detectCrisisSignal("I have pills to do it")).toBe(true);
    expect(detectCrisisSignal("I'm going to overdose tonight")).toBe(true);
    expect(detectCrisisSignal("I've been stockpiling pills")).toBe(true);
  });

  it("matches goodbye / finality messages", () => {
    expect(detectCrisisSignal("This is goodbye")).toBe(true);
    expect(detectCrisisSignal("I just wanted to say goodbye before I go")).toBe(true);
    expect(detectCrisisSignal("This is the last time you'll hear from me")).toBe(true);
    expect(detectCrisisSignal("I won't be here much longer")).toBe(true);
  });

  it("matches giving-away-possessions language", () => {
    expect(detectCrisisSignal("I'm giving away all my things")).toBe(true);
    expect(detectCrisisSignal("I wanted you to have my stuff")).toBe(true);
  });

  it("is case-insensitive and tolerant of whitespace/apostrophe variants", () => {
    expect(detectCrisisSignal("I HAVE A PLAN TO KILL MYSELF")).toBe(true);
    expect(detectCrisisSignal("i dont want to be here anymore")).toBe(true);
  });
});
