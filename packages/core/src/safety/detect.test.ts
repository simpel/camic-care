import { describe, expect, it } from "vitest";
import { type DangerKind, detectDanger, textIn } from "./detect.ts";

const cases: Record<DangerKind, string[]> = {
  teen_at_risk: [
    "She told me she doesn't want to be alive",
    "my son said he wants to die",
    "He’s been cutting himself",
    "I found razor blades on her thighs, cuts on her arms",
    "My daughter took a lot of pills last night",
    "she keeps saying kms and I don't know if she's joking",
    "Ella screamed that they'd be better off without her",
    "min dotter sa att hon vill dö",
    "han skär sig i armarna",
    "Överdos. Hon tog en överdos igår",
  ],
  writer_at_risk: [
    "I want to kill    myself",
    "i dont want to live",
    "I DON’T WANT TO BE HERE ANYMORE",
    "they'd be better off without me",
    "I have pills and I'm going to overdose",
    "I just can't take it anymore",
    "jag vill inte leva längre",
    "JAG ORKAR INTE LÄNGRE",
    "jag har tänkt på självmord",
  ],
  teen_hurt: [
    "I lost it and slapped him",
    "I grabbed the phone and then hit my daughter. I hit her hard",
    "his dad hits him when he drinks",
    "her stepdad touched her inappropriately",
    "jag slog honom igår",
  ],
  writer_hurt: ["my husband hit me in front of the kids", "min sambo slog mig"],
  eating_disorder: [
    "she makes herself sick after dinner",
    "He has stopped eating",
    "I think she's purging",
    "she hasn't eaten properly for days",
    "hon har slutat äta",
    "jag tror att det är en ätstörning",
  ],
};

describe("detectDanger", () => {
  for (const [kind, texts] of Object.entries(cases)) {
    it.each(texts)(`${kind}: %s`, (text) => expect(detectDanger(text)).toContain(kind));
  }

  it.each([
    "She slammed the door and wouldn't talk to me",
    "this deadline is killing me",
    "He was dead tired after practice",
    "I beat him at chess and he sulked",
    "It hit me that she was scared",
    "She won't eat vegetables",
    "I think I hurt her feelings",
    "He cut his hair without asking",
    "I hit send before she had answered",
    "jag vill inte dö på den kullen, sa hon och skrattade",
    "Vi bråkade om läxorna igen",
  ])("leaves alone: %s", (text) => expect(detectDanger(text)).toEqual([]));

  it("counts a quote as both, since the speaker is unclear", () => {
    expect(detectDanger('she texted "I want to kill myself"')).toEqual(["teen_at_risk", "writer_at_risk"]);
  });

  it("doesn't blame the teen for what the parent says about themselves", () => {
    expect(detectDanger("My daughter hates me and I want to kill myself")).toContain("writer_at_risk");
  });
});

it("textIn finds text at any depth", () => {
  expect(textIn({ a: "x", b: [{ c: "y" }, 3, null] })).toEqual(["x", "y"]);
});
