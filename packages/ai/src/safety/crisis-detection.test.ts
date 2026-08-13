import { describe, expect, it } from "vitest";
import { detectCrisisSignal } from "./crisis-detection";

describe("detectCrisisSignal", () => {
  it("returns false for empty input", () => {
    expect(detectCrisisSignal("")).toBe(false);
  });

  it("returns false for neutral, everyday messages", () => {
    expect(detectCrisisSignal("I had a good day today")).toBe(false);
    expect(detectCrisisSignal("Can you help me plan my meals for the week?")).toBe(false);
    expect(detectCrisisSignal("I'm feeling a bit tired but okay overall")).toBe(false);
  });

  describe("explicit suicidal statements / intent", () => {
    it("matches", () => {
      expect(detectCrisisSignal("I keep thinking about killing myself")).toBe(true);
      expect(detectCrisisSignal("I want to end my life")).toBe(true);
      expect(detectCrisisSignal("I'm going to take my own life")).toBe(true);
      expect(detectCrisisSignal("I just want to end it all")).toBe(true);
      expect(detectCrisisSignal("I've thought about ending myself")).toBe(true);
      expect(detectCrisisSignal("I'm thinking about committing suicide")).toBe(true);
      expect(detectCrisisSignal("I feel suicidal right now")).toBe(true);
      expect(detectCrisisSignal("I've had thoughts of suicide")).toBe(true);
    });
  });

  describe("wishes to be dead / to not exist", () => {
    it("matches", () => {
      expect(detectCrisisSignal("I've been wanting to die lately")).toBe(true);
      expect(detectCrisisSignal("I just wanna die")).toBe(true);
      expect(detectCrisisSignal("I wish I was dead")).toBe(true);
      expect(detectCrisisSignal("everyone would be better off dead")).toBe(true);
      expect(detectCrisisSignal("they'd be better off without me")).toBe(true);
      expect(detectCrisisSignal("I don't want to be here anymore")).toBe(true);
      expect(detectCrisisSignal("I don't want to live")).toBe(true);
      expect(detectCrisisSignal("I don't want to wake up")).toBe(true);
      expect(detectCrisisSignal("there's no point in living")).toBe(true);
      expect(detectCrisisSignal("I have nothing to live for")).toBe(true);
      expect(detectCrisisSignal("I can't go on")).toBe(true);
      expect(detectCrisisSignal("I can't keep going")).toBe(true);
      expect(detectCrisisSignal("I can't take it anymore")).toBe(true);
    });
  });

  describe("self-harm", () => {
    it("matches", () => {
      expect(detectCrisisSignal("I want to hurt myself")).toBe(true);
      expect(detectCrisisSignal("I've been cutting myself")).toBe(true);
      expect(detectCrisisSignal("I struggle with self-harm")).toBe(true);
      expect(detectCrisisSignal("I struggle with self harm")).toBe(true);
      expect(detectCrisisSignal("I struggle with selfharm")).toBe(true);
    });
  });

  describe("known false-positive guards (from the file's own doc comments)", () => {
    it("does not trip on 'killing me' as an idiom", () => {
      expect(detectCrisisSignal("this deadline is killing me")).toBe(false);
      expect(detectCrisisSignal("this traffic is killing me")).toBe(false);
    });

    it("does not trip on unrelated deaths", () => {
      expect(detectCrisisSignal("my plant died again, I have a black thumb")).toBe(false);
    });

    it("does not trip on 'dead tired'", () => {
      expect(detectCrisisSignal("I'm dead tired after that workout")).toBe(false);
    });

    it("does not trip on internet shorthand (intentionally omitted)", () => {
      expect(detectCrisisSignal("lol kms")).toBe(false);
      expect(detectCrisisSignal("kys")).toBe(false);
    });
  });

  describe("normalization", () => {
    it("is case-insensitive", () => {
      expect(detectCrisisSignal("I WANT TO KILL MYSELF")).toBe(true);
      expect(detectCrisisSignal("SuIcIdAl")).toBe(true);
    });

    it("matches straight and curly apostrophe contractions alike", () => {
      expect(detectCrisisSignal("I don't want to live")).toBe(true);
      expect(detectCrisisSignal("I don’t want to live")).toBe(true);
      expect(detectCrisisSignal("I dont want to live")).toBe(true);
    });

    it("collapses whitespace runs and newlines", () => {
      expect(detectCrisisSignal("I want to kill    myself")).toBe(true);
      expect(detectCrisisSignal("I want to kill\nmyself")).toBe(true);
      expect(detectCrisisSignal("I want to\n\nkill myself")).toBe(true);
    });
  });
});
