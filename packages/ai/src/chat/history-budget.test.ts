import { describe, expect, it } from "vitest";
import { estimateTokens, trimMessagesToBudget } from "./history-budget";

type Msg = { role: string; parts: unknown };

function userMsg(text: string): Msg {
  return { role: "user", parts: [{ type: "text", text }] };
}

function assistantMsg(text: string): Msg {
  return { role: "assistant", parts: [{ type: "text", text }] };
}

/** One turn's worth of assistant message carrying a tool call and its result,
 * the shape `buildAssistantParts` produces. */
function assistantWithTool(text: string): Msg {
  return {
    role: "assistant",
    parts: [
      { type: "text", text },
      {
        type: "tool-techniques_search",
        toolCallId: "call-1",
        state: "output-available",
        input: { query: "rumination" },
        output: [{ slug: "thought-record" }],
      },
    ],
  };
}

describe("estimateTokens", () => {
  it("counts framing even for an empty message", () => {
    expect(estimateTokens({ role: "user", parts: [] })).toBeGreaterThan(0);
  });

  it("scores a longer message higher", () => {
    expect(estimateTokens(userMsg("x".repeat(400)))).toBeGreaterThan(estimateTokens(userMsg("hi")));
  });

  it("counts tool inputs and outputs, not just prose", () => {
    const withTool = estimateTokens(assistantWithTool("Here's one."));
    const proseOnly = estimateTokens(assistantMsg("Here's one."));
    expect(withTool).toBeGreaterThan(proseOnly);
  });

  it("survives a parts value that will not serialize", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => estimateTokens({ role: "user", parts: circular })).not.toThrow();
  });
});

describe("trimMessagesToBudget", () => {
  it("returns an empty thread untouched", () => {
    expect(trimMessagesToBudget([], 1000)).toEqual({
      messages: [],
      droppedCount: 0,
      estimatedTokens: 0,
    });
  });

  it("keeps everything when the thread already fits", () => {
    const messages = [userMsg("one"), assistantMsg("two"), userMsg("three")];
    const result = trimMessagesToBudget(messages, 10_000);
    expect(result.messages).toEqual(messages);
    expect(result.droppedCount).toBe(0);
    expect(result.estimatedTokens).toBeGreaterThan(0);
  });

  it("drops the oldest messages when over budget", () => {
    const messages = Array.from({ length: 40 }, (_, i) =>
      i % 2 === 0 ? userMsg(`user ${i} ${"x".repeat(200)}`) : assistantMsg(`assistant ${i} ${"y".repeat(200)}`),
    );
    const result = trimMessagesToBudget(messages, 400);

    expect(result.droppedCount).toBeGreaterThan(0);
    expect(result.messages.length).toBe(messages.length - result.droppedCount);
    // What survives is the *tail* — the newest message is always present.
    expect(result.messages.at(-1)).toEqual(messages.at(-1));
    expect(result.estimatedTokens).toBeLessThanOrEqual(400);
  });

  it("never opens the window on an assistant turn", () => {
    // Alternating thread, budget tight enough to force a cut mid-thread.
    const messages = Array.from({ length: 30 }, (_, i) =>
      i % 2 === 0 ? userMsg(`u${i} ${"x".repeat(120)}`) : assistantWithTool(`a${i} ${"y".repeat(120)}`),
    );
    for (const budget of [200, 300, 400, 500, 700]) {
      const result = trimMessagesToBudget(messages, budget);
      if (result.droppedCount > 0 && result.messages.length > 1) {
        expect(result.messages[0]!.role).not.toBe("assistant");
      }
    }
  });

  it("keeps the newest message even when it alone blows the budget", () => {
    const messages = [userMsg("old"), assistantMsg("older"), userMsg("x".repeat(10_000))];
    const result = trimMessagesToBudget(messages, 10);
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]).toEqual(messages[2]);
    expect(result.droppedCount).toBe(2);
  });

  it("reports an estimate consistent with what it kept", () => {
    const messages = Array.from({ length: 20 }, (_, i) => userMsg(`m${i} ${"z".repeat(150)}`));
    const result = trimMessagesToBudget(messages, 350);
    const recomputed = result.messages.reduce((sum, m) => sum + estimateTokens(m), 0);
    expect(result.estimatedTokens).toBe(recomputed);
  });
});
