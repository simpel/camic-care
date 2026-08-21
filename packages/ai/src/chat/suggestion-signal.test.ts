import { describe, expect, it } from "vitest";
import {
  clearsSuggestionGate,
  computeWindowSignalScore,
  detectAffectSignal,
  suggestionAlreadyOfferedInWindow,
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
    expect(computeWindowSignalScore([])).toEqual({
      persistence: 0,
      diversity: 0,
      qualifyingTurns: 0,
      windowTurns: 0,
    });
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
  /** The seeded `SuggestionPolicy` defaults — the deliberately low threshold. */
  const LOW = { minPersistence: 0.3, minQualifyingTurns: 1, minDiversity: 1 };
  /** The thresholds this gate shipped with, before they became policy data.
   * Kept as a fixture rather than deleted: these cases are what demonstrate the
   * thresholds genuinely drive the decision, rather than the structure having
   * been quietly reduced to always-true. */
  const CONSERVATIVE = { minPersistence: 0.4, minQualifyingTurns: 2, minDiversity: 2 };

  const score = (persistence: number, diversity: number, qualifyingTurns: number) => ({
    persistence,
    diversity,
    qualifyingTurns,
    windowTurns: Math.max(qualifyingTurns, 1),
  });

  it("clears on a single qualifying turn under the low policy", () => {
    // The behaviour change the low threshold exists for: one turn of ordinary
    // venting is now enough. Under the conservative policy this same window
    // stayed closed until a second qualifying turn arrived.
    expect(clearsSuggestionGate(score(1, 1, 1), LOW)).toBe(true);
    expect(clearsSuggestionGate(score(1, 1, 1), CONSERVATIVE)).toBe(false);
  });

  it("clears once persistence and qualifying-turn count both clear their bars", () => {
    expect(clearsSuggestionGate(score(0.5, 1, 2), LOW)).toBe(true);
    expect(clearsSuggestionGate(score(0.5, 1, 2), CONSERVATIVE)).toBe(true);
  });

  it("clears on diversity alone even with low persistence", () => {
    expect(clearsSuggestionGate(score(0.2, 2, 1), LOW)).toBe(true);
    expect(clearsSuggestionGate(score(0.2, 2, 1), CONSERVATIVE)).toBe(true);
  });

  it("stays closed when nothing in the window qualified at all", () => {
    // The floor that survives any threshold: no affect signal anywhere in the
    // window means no offer, however low the policy is set. This is the case
    // that must not regress, since it's what keeps the gate from firing on
    // ordinary logistics and small talk.
    expect(clearsSuggestionGate(score(0, 0, 0), LOW)).toBe(false);
    expect(clearsSuggestionGate(score(0, 0, 0), CONSERVATIVE)).toBe(false);
  });

  it("respects a policy configured stricter than either preset", () => {
    const strict = { minPersistence: 0.9, minQualifyingTurns: 4, minDiversity: 4 };
    expect(clearsSuggestionGate(score(1, 3, 3), strict)).toBe(false);
    expect(clearsSuggestionGate(score(1, 3, 3), LOW)).toBe(true);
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

  it("returns true for an empty-handed techniques_search — its card still offers a general session", () => {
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
              output: { results: [], sessionContext: null, generic: { title: "Practice session" } },
            },
          ],
        },
      ]),
    ).toBe(true);
  });

  it("returns false for a search that never resolved — no card was ever rendered", () => {
    expect(
      suggestionAlreadyOfferedInWindow([
        {
          role: "assistant",
          parts: [{ type: "tool-techniques_search", toolCallId: "1", state: "input-available" }],
        },
      ]),
    ).toBe(false);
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
