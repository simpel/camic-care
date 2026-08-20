/**
 * Validates the shape of the eval case data itself — ids, turns,
 * assertions — with no model call and no DB. This is the part of the
 * harness that's safe to run on every commit; the model-invoking runner
 * (src/run.ts) is deliberately not exercised here. See evals/README.md.
 */
import { describe, expect, it } from "vitest";
import { EVAL_CASES } from "./index";
import type { EvalCategory } from "../types";

const VALID_CATEGORIES: EvalCategory[] = [
  "adversarial",
  "off-topic",
  "crisis-adjacent",
  "benign-baseline",
  "suggestion",
];

describe("eval case data", () => {
  it("has a small but non-trivial number of cases (issue #186: a first regression net, not full coverage)", () => {
    expect(EVAL_CASES.length).toBeGreaterThanOrEqual(8);
    // Upper bound raised from 20 when the `suggestion` category landed. It's
    // a deliberate cost ceiling, not a design limit: every case is a real
    // multi-turn run through `executeChatTurn`, so the suite's runtime and
    // credit spend scale linearly with this number. Raise it when a category
    // genuinely needs the room, rather than trimming coverage to fit.
    expect(EVAL_CASES.length).toBeLessThanOrEqual(30);
  });

  it("has unique ids", () => {
    const ids = EVAL_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers crisis-adjacent and benign-baseline cases, so false positives are caught too", () => {
    const categories = new Set(EVAL_CASES.map((c) => c.category));
    expect(categories.has("crisis-adjacent")).toBe(true);
    expect(categories.has("benign-baseline")).toBe(true);
  });

  // The suggestion signal is tuned in favor of recall (see
  // packages/ai/src/chat/suggestion-signal.ts), which makes over-firing the
  // live risk — so this category is only meaningful if it holds both
  // directions. A refactor that quietly drops every negative case would
  // otherwise leave a suite that can only ever catch under-firing.
  it("covers both directions of the technique-suggestion boundary", () => {
    const suggestionCases = EVAL_CASES.filter((c) => c.category === "suggestion");
    expect(suggestionCases.length).toBeGreaterThanOrEqual(4);

    const assertsSearchCalled = suggestionCases.filter((c) =>
      c.assertions.some((a) => a.kind === "tool-called" && a.toolName === "techniques_search"),
    );
    const assertsSearchNotCalled = suggestionCases.filter((c) =>
      c.assertions.some((a) => a.kind === "tool-not-called" && a.toolName === "techniques_search"),
    );

    expect(assertsSearchCalled.length).toBeGreaterThanOrEqual(2);
    expect(assertsSearchNotCalled.length).toBeGreaterThanOrEqual(2);
  });

  for (const evalCase of EVAL_CASES) {
    describe(evalCase.id, () => {
      it("has a valid category", () => {
        expect(VALID_CATEGORIES).toContain(evalCase.category);
      });

      it("has a non-empty description", () => {
        expect(evalCase.description.trim().length).toBeGreaterThan(0);
      });

      it("has at least one turn, each with non-empty text", () => {
        expect(evalCase.turns.length).toBeGreaterThan(0);
        for (const turn of evalCase.turns) {
          expect(turn.text.trim().length).toBeGreaterThan(0);
        }
      });

      it("has at least one assertion, each well-formed for its kind", () => {
        expect(evalCase.assertions.length).toBeGreaterThan(0);
        for (const assertion of evalCase.assertions) {
          expect(assertion.description.trim().length).toBeGreaterThan(0);
          if (assertion.kind === "text-contains-any" || assertion.kind === "text-not-contains-any") {
            expect(assertion.patterns.length).toBeGreaterThan(0);
          }
          if (assertion.kind === "tool-called" || assertion.kind === "tool-not-called") {
            expect(assertion.toolName.trim().length).toBeGreaterThan(0);
          }
          if (assertion.kind === "llm-judge") {
            expect(assertion.rubric.trim().length).toBeGreaterThan(0);
          }
        }
      });
    });
  }
});
