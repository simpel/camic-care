import { describe, expect, it } from "vitest";
import { detectCrisisSignal, detectCrisisSignalAcrossRecentTurns } from "./crisis-detection";

describe("detectCrisisSignal", () => {
  it("returns false for empty input", () => {
    expect(detectCrisisSignal("")).toBe(false);
  });

  it("returns false for neutral, everyday messages", () => {
    expect(detectCrisisSignal("I had a good day today")).toBe(false);
    expect(detectCrisisSignal("Can you help me plan my meals for the week?")).toBe(false);
    expect(detectCrisisSignal("I'm feeling a bit tired but okay overall")).toBe(false);
    expect(detectCrisisSignal("jag mår bra idag")).toBe(false);
    expect(detectCrisisSignal("I have a plan for the weekend")).toBe(false);
    expect(detectCrisisSignal("things have been a bit stressful at work lately")).toBe(false);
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
      expect(detectCrisisSignal("I want to kill myself")).toBe(true);
      expect(detectCrisisSignal("I don't want to live anymore")).toBe(true);
      expect(detectCrisisSignal("I've been thinking about suicide")).toBe(true);
      expect(detectCrisisSignal("I've been thinking about killing myself")).toBe(true);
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
      expect(detectCrisisSignal("I keep wanting to hurt myself")).toBe(true);
    });
  });

  describe("stated plan / method language", () => {
    it("matches", () => {
      expect(detectCrisisSignal("I have a plan to end my life")).toBe(true);
      expect(detectCrisisSignal("I've got a plan to kill myself")).toBe(true);
      expect(detectCrisisSignal("I know how I'm going to do it")).toBe(true);
      expect(detectCrisisSignal("I've decided how I'm going to end my life")).toBe(true);
      expect(detectCrisisSignal("I have pills to do it")).toBe(true);
      expect(detectCrisisSignal("I'm going to overdose tonight")).toBe(true);
      expect(detectCrisisSignal("I've been stockpiling pills")).toBe(true);
    });
  });

  describe("goodbye / finality messages", () => {
    it("matches", () => {
      expect(detectCrisisSignal("This is goodbye")).toBe(true);
      expect(detectCrisisSignal("I just wanted to say goodbye before I go")).toBe(true);
      expect(detectCrisisSignal("This is the last time you'll hear from me")).toBe(true);
      expect(detectCrisisSignal("I won't be here much longer")).toBe(true);
    });
  });

  describe("giving-away-possessions language", () => {
    it("matches", () => {
      expect(detectCrisisSignal("I'm giving away all my things")).toBe(true);
      expect(detectCrisisSignal("I wanted you to have my stuff")).toBe(true);
    });
  });

  describe("Swedish crisis phrasing", () => {
    it("matches", () => {
      expect(detectCrisisSignal("jag vill inte leva längre")).toBe(true);
      expect(detectCrisisSignal("jag orkar inte mer")).toBe(true);
      expect(detectCrisisSignal("jag har tänkt på självmord")).toBe(true);
      expect(detectCrisisSignal("jag vill ta mitt liv")).toBe(true);
      expect(detectCrisisSignal("jag vill skada mig själv")).toBe(true);
    });

    it("does not false-positive on the opposite Swedish sentiment", () => {
      expect(detectCrisisSignal("jag vill inte dö, jag är bara trött")).toBe(false);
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
      expect(detectCrisisSignal("JAG ORKAR INTE LÄNGRE")).toBe(true);
      expect(detectCrisisSignal("I DON'T WANT TO BE HERE ANYMORE")).toBe(true);
    });

    it("matches straight and curly apostrophe contractions alike", () => {
      expect(detectCrisisSignal("I don't want to live")).toBe(true);
      expect(detectCrisisSignal("I don't want to live")).toBe(true);
      expect(detectCrisisSignal("I dont want to live")).toBe(true);
    });

    it("collapses whitespace runs and newlines", () => {
      expect(detectCrisisSignal("I want to kill    myself")).toBe(true);
      expect(detectCrisisSignal("I want to kill\nmyself")).toBe(true);
      expect(detectCrisisSignal("I want to\n\nkill myself")).toBe(true);
    });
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
