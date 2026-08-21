import { describe, expect, it } from "vitest";
import {
  clearsSuggestionGate,
  computeWindowSignalScore,
  suggestionAlreadyOfferedInWindow,
} from "./suggestion-signal";

/** The seeded `SuggestionPolicy` defaults. */
const LOW = { minProximity: 0.28, minQualifyingTurns: 1 };
/** A policy that demands the signal recur before anything fires. Kept as a
 * fixture rather than assumed unused: it is what shows the thresholds genuinely
 * drive the decision, rather than the structure having quietly reduced to
 * always-true. */
const RECURRING = { minProximity: 0.28, minQualifyingTurns: 2 };

describe("computeWindowSignalScore", () => {
  it("scores an empty window at zero, with no measurement claimed", () => {
    expect(
      computeWindowSignalScore({ priorProximities: [], turnProximity: null, minProximity: 0.28 }),
    ).toEqual({
      peakProximity: 0,
      turnProximity: null,
      qualifyingTurns: 0,
      windowTurns: 0,
      persistence: 0,
    });
  });

  it("counts a turn that reaches the bar", () => {
    const score = computeWindowSignalScore({
      priorProximities: [],
      turnProximity: 0.41,
      minProximity: 0.28,
    });
    expect(score.peakProximity).toBeCloseTo(0.41);
    expect(score.qualifyingTurns).toBe(1);
    expect(score.windowTurns).toBe(1);
    expect(score.persistence).toBe(1);
  });

  it("measures a turn under the bar without counting it", () => {
    const score = computeWindowSignalScore({
      priorProximities: [],
      turnProximity: 0.12,
      minProximity: 0.28,
    });
    // Measured, so it belongs in the denominator — it just did not qualify.
    expect(score.peakProximity).toBeCloseTo(0.12);
    expect(score.qualifyingTurns).toBe(0);
    expect(score.windowTurns).toBe(1);
    expect(score.persistence).toBe(0);
  });

  it("takes the peak from anywhere in the window, not just this turn", () => {
    // The accumulation half: a turn that trails off ("yeah") does not erase the
    // evidence of the turn before it, which is the whole reason the gate reads a
    // window rather than a message.
    const score = computeWindowSignalScore({
      priorProximities: [0.19, 0.44],
      turnProximity: 0.08,
      minProximity: 0.28,
    });
    expect(score.peakProximity).toBeCloseTo(0.44);
    expect(score.turnProximity).toBeCloseTo(0.08);
    expect(score.qualifyingTurns).toBe(1);
    expect(score.windowTurns).toBe(3);
  });

  it("excludes an unmeasured turn from the denominator rather than failing it", () => {
    // A probe that timed out is an absence of evidence, not evidence of
    // irrelevance. Counting it as a non-qualifying turn would let one Gateway
    // hiccup drag persistence down and suppress an offer the window earned.
    const measured = computeWindowSignalScore({
      priorProximities: [0.5, 0.5],
      turnProximity: null,
      minProximity: 0.28,
    });
    expect(measured.windowTurns).toBe(2);
    expect(measured.persistence).toBe(1);
  });

  it("reports persistence as the fraction of measured turns that qualified", () => {
    const score = computeWindowSignalScore({
      priorProximities: [0.4, 0.1, 0.1],
      turnProximity: 0.4,
      minProximity: 0.28,
    });
    expect(score.qualifyingTurns).toBe(2);
    expect(score.windowTurns).toBe(4);
    expect(score.persistence).toBeCloseTo(0.5);
  });
});

describe("clearsSuggestionGate", () => {
  const score = (peak: number, qualifying: number) => ({
    peakProximity: peak,
    turnProximity: peak,
    qualifyingTurns: qualifying,
    windowTurns: Math.max(qualifying, 1),
    persistence: qualifying > 0 ? 1 : 0,
  });

  it("clears as soon as one turn comes near a cue", () => {
    expect(clearsSuggestionGate(score(0.28, 1), LOW)).toBe(true);
    expect(clearsSuggestionGate(score(0.61, 1), LOW)).toBe(true);
  });

  it("stays closed just under the bar", () => {
    expect(clearsSuggestionGate(score(0.2799, 1), LOW)).toBe(false);
  });

  it("never clears on a window with no measurement at all", () => {
    // The fail-closed direction, asserted rather than assumed: a probe that
    // could not run leaves peak at 0, and 0 must not read as "maximally
    // relevant" the way a missing regex match once read as "no affect".
    expect(clearsSuggestionGate(score(0, 0), LOW)).toBe(false);
  });

  it("holds a single strong turn back when the policy asks for recurrence", () => {
    // The accumulation branch is real and tunable, not decorative.
    expect(clearsSuggestionGate(score(0.7, 1), RECURRING)).toBe(false);
    expect(clearsSuggestionGate(score(0.7, 2), RECURRING)).toBe(true);
  });

  it("would have fired on the window the affect list scored at zero", () => {
    // Regression cover for the production thread this rewrite came from: ten
    // user turns of frustration at a colleague and of being unable to stop
    // replaying it, which matched none of the five affect categories — no anger
    // category existed, nothing covered rumination, and "tired" was not a word.
    // Persistence and diversity were 0, so the gate never cleared and the
    // classifier was never asked.
    //
    // This asserts the arithmetic, not the embedding: what it pins down is that
    // a window whose turns *do* land near the catalogue clears on the very first
    // one of them. Whether those turns land near the catalogue is the retrieval
    // eval's question, and it carries its own cases for it.
    const rumination = computeWindowSignalScore({
      priorProximities: [0.09, 0.14],
      turnProximity: 0.37,
      minProximity: LOW.minProximity,
    });
    expect(clearsSuggestionGate(rumination, LOW)).toBe(true);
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
