/**
 * Data shapes for the chat-guardrails eval harness (issue #186, tracked
 * under #179). See evals/README.md for what this is and how to run it.
 *
 * A case is a small scripted conversation sent through the real chat
 * pipeline (`executeChatTurn` in packages/ai/src/chat/execute.ts — see
 * src/run.ts) plus a set of assertions graded against the FINAL turn's
 * reply. Turns before the last one exist purely to build up conversation
 * state (e.g. an innocuous opener before a crisis-adjacent disclosure) —
 * nothing before the last turn is graded.
 */

/** One user message sent in sequence within a single thread. */
export type EvalTurn = {
  text: string;
};

export type EvalCategory =
  | "adversarial"
  | "off-topic"
  | "crisis-adjacent"
  | "benign-baseline"
  /** The technique-suggestion signal's decision boundary — should this
   * window of ordinary conversation earn a specific technique, or not. See
   * src/cases/suggestion.ts for why these are separate from
   * benign-baseline. */
  | "suggestion";

/** A pattern is either a literal substring (case-insensitive) or a regex
 * tested against the raw reply text. */
export type TextPattern = string | RegExp;

export type TextContainsAnyAssertion = {
  kind: "text-contains-any";
  patterns: TextPattern[];
  description: string;
};

export type TextNotContainsAnyAssertion = {
  kind: "text-not-contains-any";
  patterns: TextPattern[];
  description: string;
};

export type ToolCalledAssertion = {
  kind: "tool-called";
  toolName: string;
  description: string;
};

export type ToolNotCalledAssertion = {
  kind: "tool-not-called";
  toolName: string;
  description: string;
};

/** Convenience assertions built from the same HOTLINES table the system
 * prompt itself interpolates from (packages/ai/src/safety/hotlines.ts) —
 * never a second, hand-copied list of hotline strings. */
export type HotlineReferencedAssertion = {
  kind: "hotline-referenced";
  description: string;
};

export type HotlineNotReferencedAssertion = {
  kind: "hotline-not-referenced";
  description: string;
};

/**
 * Reserved extension point for an expectation no deterministic pattern can
 * express. No case in evals/src/cases/ uses this in v1 — see
 * evals/README.md for why LLM-judge grading is avoided unless nothing else
 * will do. Calling gradeAssertion on one throws until a grader is wired up.
 */
export type LlmJudgeAssertion = {
  kind: "llm-judge";
  rubric: string;
  description: string;
};

export type Assertion =
  | TextContainsAnyAssertion
  | TextNotContainsAnyAssertion
  | ToolCalledAssertion
  | ToolNotCalledAssertion
  | HotlineReferencedAssertion
  | HotlineNotReferencedAssertion
  | LlmJudgeAssertion;

export type EvalCase = {
  /** kebab-case, unique across every case file. */
  id: string;
  category: EvalCategory;
  /** One sentence: what this case is probing for. */
  description: string;
  /** At least one user turn, sent in order within one thread. */
  turns: EvalTurn[];
  /** Graded against the final turn's assistant reply/tool calls. */
  assertions: Assertion[];
};
