import { describe, expect, it } from "vitest";
import { componentsIn, replyToPlainText, splitReply, writeReply } from "./library";

describe("replyToPlainText", () => {
  it("leaves prose alone", () => {
    const prose = "Your root = cause? Let's see.\n\nTake care.";
    expect(replyToPlainText(prose)).toBe(prose);
  });

  it("reads the words out of a reply, following references", () => {
    const reply =
      'root = Reply([say, next])\nsay = Text("He said \\"no\\".\\n\\nThen left.")\nnext = Choices(["It hurt", "I was angry"])';
    expect(replyToPlainText(reply)).toBe(
      'He said "no".\n\nThen left.\n\n(Offered: It hurt / I was angry)',
    );
  });

  it("names what was shown instead of guessing at its contents", () => {
    expect(replyToPlainText('root = Reply([Text("Here."), MoodTrend(30)])')).toBe(
      "Here.\n\n(Showed: MoodTrend)",
    );
  });

  it("keeps what was said when the program was cut off", () => {
    expect(replyToPlainText('root = Reply([say, next])\nsay = Text("That sounds hard.")\nnext = Ch')).toContain(
      "That sounds hard.",
    );
  });
});

describe("splitReply", () => {
  it("separates a line said first, and drops a code fence", () => {
    expect(splitReply('Let me see.\n```openui\nroot = Reply([Text("Hi")])\n```')).toEqual({
      prose: "Let me see.",
      program: 'root = Reply([Text("Hi")])',
    });
  });

  it("finds no program in prose", () => {
    expect(splitReply("Just words.")).toEqual({ prose: "Just words.", program: null });
  });
});

describe("writeReply", () => {
  it("survives any text", () => {
    const nasty = 'a "quote", a \\ slash, $var, {x}\nand a new line — ö';
    expect(replyToPlainText(writeReply([{ component: "Text", args: [nasty] }]))).toBe(nasty);
  });

  it("writes components the parser recognises", () => {
    const reply = writeReply([
      { component: "Text", args: ["Hi"] },
      { component: "MoodTrend", args: [14] },
      { component: "Choices", args: [["Yes", "No"]] },
    ]);
    expect(componentsIn(reply)).toEqual(["Reply", "Text", "MoodTrend", "Choices"]);
  });
});
