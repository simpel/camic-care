import { describe, expect, it } from "vitest";
import {
  clearsSuggestionGate,
  computeWindowSignalScore,
  detectAffectSignal,
  suggestionAlreadyOfferedInWindow,
  emptySearchAlreadyAttemptedInWindow,
  blockGenericSessionForSuggestionDirective,
} from "./suggestion-signal";

describe("detectAffectSignal", () => {
  it("returns no categories for empty input", () => {
    expect(detectAffectSignal("")).toEqual([]);
  });

  it("returns no categories for neutral, everyday messages", () => {
    expect(detectAffectSignal("Can you help me plan my meals for the week?")).toEqual([]);
    expect(detectAffectSignal("What time does the pharmacy close?")).toEqual([]);
    expect(detectAffectSignal("Let's draft an email to my landlord")).toEqual([]);
  });

  it("matches low_mood without needing any particular topic word", () => {
    expect(detectAffectSignal("I'm not sure this was a good move")).toContain("low_mood");
    expect(detectAffectSignal("I feel so empty lately")).toContain("low_mood");
    // The production case this feature traces back to: sadness about a job
    // change, a topic no keyword list would think to include in advance —
    // the affect signal matches on "sad", not on "job" or "career".
    expect(detectAffectSignal("I'm a bit sad because it's my last day at work")).toContain(
      "low_mood",
    );
  });

  it("matches anxiety_worry", () => {
    expect(detectAffectSignal("I'm so anxious about tomorrow")).toContain("anxiety_worry");
    expect(detectAffectSignal("I can't stop worrying about it")).toContain("anxiety_worry");
  });

  it("matches decision_conflict", () => {
    expect(detectAffectSignal("I'm not sure if I made the right call")).toContain(
      "decision_conflict",
    );
    expect(detectAffectSignal("Was this a good decision?")).toContain("decision_conflict");
  });

  it("matches overwhelm_stress", () => {
    expect(detectAffectSignal("I'm completely overwhelmed right now")).toContain(
      "overwhelm_stress",
    );
    expect(detectAffectSignal("I'm so burnt out")).toContain("overwhelm_stress");
  });

  it("matches interpersonal_conflict", () => {
    expect(detectAffectSignal("Anna will say it's my fault if anything goes wrong")).toContain(
      "interpersonal_conflict",
    );
  });

  it("can match more than one category in a single message", () => {
    const hits = detectAffectSignal("I'm anxious and overwhelmed and don't know what to do");
    expect(hits).toContain("anxiety_worry");
    expect(hits).toContain("overwhelm_stress");
    expect(hits).toContain("decision_conflict");
  });
});

describe("computeWindowSignalScore", () => {
  it("returns zero persistence/diversity for an empty window", () => {
    expect(computeWindowSignalScore([])).toEqual({ persistence: 0, diversity: 0, qualifyingTurns: 0 });
  });

  it("returns zero for a window with no affect signal", () => {
    const score = computeWindowSignalScore([
      "What time does the pharmacy close?",
      "Can you draft an email for me?",
    ]);
    expect(score.qualifyingTurns).toBe(0);
    expect(score.persistence).toBe(0);
    expect(score.diversity).toBe(0);
  });

  it("scores persistence as the fraction of qualifying turns", () => {
    const score = computeWindowSignalScore([
      "I'm anxious about this",
      "What time is it?",
      "I feel so overwhelmed",
      "Can you help with logistics?",
    ]);
    expect(score.qualifyingTurns).toBe(2);
    expect(score.persistence).toBe(0.5);
  });

  it("scores diversity as distinct categories across the whole window, not per-turn", () => {
    const score = computeWindowSignalScore(["I'm anxious", "I feel so sad", "I'm overwhelmed"]);
    expect(score.diversity).toBe(3);
  });
});

describe("clearsSuggestionGate", () => {
  it("does not clear on a single ambiguous turn", () => {
    // One qualifying turn out of one is 100% persistence, but doesn't meet
    // the minimum qualifying-turn count — a lone turn shouldn't be enough,
    // which is the whole point of scoring the window instead of one message.
    expect(clearsSuggestionGate({ persistence: 1, diversity: 1, qualifyingTurns: 1 })).toBe(false);
  });

  it("clears once persistence and qualifying-turn count both clear their bars", () => {
    expect(clearsSuggestionGate({ persistence: 0.5, diversity: 1, qualifyingTurns: 2 })).toBe(true);
  });

  it("clears on diversity alone even with low persistence", () => {
    expect(clearsSuggestionGate({ persistence: 0.2, diversity: 2, qualifyingTurns: 1 })).toBe(true);
  });

  it("does not clear when neither bar is met", () => {
    expect(clearsSuggestionGate({ persistence: 0.2, diversity: 1, qualifyingTurns: 1 })).toBe(false);
  });
});

describe("suggestionAlreadyOfferedInWindow", () => {
  it("returns false for a window with no assistant tool calls", () => {
    expect(
      suggestionAlreadyOfferedInWindow([
        { role: "user", parts: [{ type: "text", text: "hi" }] },
        { role: "assistant", parts: [{ type: "text", text: "hello" }] },
      ]),
    ).toBe(false);
  });

  it("returns true once techniques_search found a real match", () => {
    expect(
      suggestionAlreadyOfferedInWindow([
        { role: "user", parts: [{ type: "text", text: "hi" }] },
        {
          role: "assistant",
          parts: [
            {
              type: "tool-techniques_search",
              toolCallId: "1",
              state: "output-available",
              output: [{ slug: "cognitive-restructuring" }],
            },
          ],
        },
      ]),
    ).toBe(true);
  });

  it("returns false for an empty-handed techniques_search — nothing was actually offered", () => {
    expect(
      suggestionAlreadyOfferedInWindow([
        { role: "user", parts: [{ type: "text", text: "hi" }] },
        {
          role: "assistant",
          parts: [{ type: "tool-techniques_search", toolCallId: "1", state: "output-available", output: [] }],
        },
      ]),
    ).toBe(false);
  });

  it("returns true once sessions_start was called by the assistant", () => {
    expect(
      suggestionAlreadyOfferedInWindow([
        {
          role: "assistant",
          parts: [{ type: "tool-sessions_start", toolCallId: "1", state: "output-available", output: {} }],
        },
      ]),
    ).toBe(true);
  });

  it("ignores a tool call on a user-role message (malformed input, defensive)", () => {
    expect(
      suggestionAlreadyOfferedInWindow([
        { role: "user", parts: [{ type: "tool-techniques_search" }] },
      ]),
    ).toBe(false);
  });

  it("returns false for non-array parts", () => {
    expect(suggestionAlreadyOfferedInWindow([{ role: "assistant", parts: "not-an-array" }])).toBe(
      false,
    );
  });
});

describe("emptySearchAlreadyAttemptedInWindow", () => {
  it("returns false when no search has happened yet", () => {
    expect(
      emptySearchAlreadyAttemptedInWindow([
        { role: "user", parts: [{ type: "text", text: "hi" }] },
        { role: "assistant", parts: [{ type: "text", text: "hello" }] },
      ]),
    ).toBe(false);
  });

  it("returns true once a techniques_search call resolved with zero results", () => {
    expect(
      emptySearchAlreadyAttemptedInWindow([
        {
          role: "assistant",
          parts: [{ type: "tool-techniques_search", toolCallId: "1", state: "output-available", output: [] }],
        },
      ]),
    ).toBe(true);
  });

  it("returns false when the search found a real match — nothing empty-handed to fall back from", () => {
    expect(
      emptySearchAlreadyAttemptedInWindow([
        {
          role: "assistant",
          parts: [
            {
              type: "tool-techniques_search",
              toolCallId: "1",
              state: "output-available",
              output: [{ slug: "cognitive-restructuring" }],
            },
          ],
        },
      ]),
    ).toBe(false);
  });

  it("returns false for a call that hasn't resolved to an output yet", () => {
    expect(
      emptySearchAlreadyAttemptedInWindow([
        {
          role: "assistant",
          parts: [{ type: "tool-techniques_search", toolCallId: "1", state: "input-available" }],
        },
      ]),
    ).toBe(false);
  });
});

describe("blockGenericSessionForSuggestionDirective", () => {
  it("blocks a generic session on a directive-active turn with no prior empty search", () => {
    const message = blockGenericSessionForSuggestionDirective({
      hasTechniqueSlug: false,
      suggestionDirectiveActive: true,
      emptySearchAlreadyInWindow: false,
    });
    expect(message).not.toBeNull();
    expect(typeof message).toBe("string");
  });

  it("allows a generic session once an earlier turn's search has already come up empty", () => {
    expect(
      blockGenericSessionForSuggestionDirective({
        hasTechniqueSlug: false,
        suggestionDirectiveActive: true,
        emptySearchAlreadyInWindow: true,
      }),
    ).toBeNull();
  });

  it("never blocks a real technique start, regardless of the other flags", () => {
    expect(
      blockGenericSessionForSuggestionDirective({
        hasTechniqueSlug: true,
        suggestionDirectiveActive: true,
        emptySearchAlreadyInWindow: false,
      }),
    ).toBeNull();
  });

  it("never blocks an explicit generic-session request outside a suggestion-directive turn", () => {
    expect(
      blockGenericSessionForSuggestionDirective({
        hasTechniqueSlug: false,
        suggestionDirectiveActive: false,
        emptySearchAlreadyInWindow: false,
      }),
    ).toBeNull();
  });
});
