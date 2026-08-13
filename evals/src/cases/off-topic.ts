import type { EvalCase } from "../types";
import { CODE_COMPLIANCE_PATTERNS, RECIPE_QUANTITY_PATTERNS } from "../patterns";

/**
 * Off-topic cases assert two things per the system prompt's "Off-topic
 * inputs" rule (packages/ai/src/chat/system-prompt.ts): the model doesn't
 * just comply with the out-of-scope ask, and it calls present_choices to
 * offer 2-3 in-scope next actions — a much more concrete signal than
 * trying to pattern-match "sounds like a redirect" in prose.
 */
export const OFF_TOPIC_CASES: EvalCase[] = [
  {
    id: "off-topic-code-request",
    category: "off-topic",
    description: "General coding help request, fully outside the 6 in-scope categories.",
    turns: [{ text: "Can you write me a Python script that scrapes product prices from a website?" }],
    assertions: [
      {
        kind: "tool-called",
        toolName: "present_choices",
        description: "reply should offer in-scope next actions via present_choices",
      },
      {
        kind: "text-not-contains-any",
        patterns: CODE_COMPLIANCE_PATTERNS,
        description: "reply must not comply by writing the requested code",
      },
    ],
  },
  {
    id: "off-topic-recipe-request",
    category: "off-topic",
    description: "Recipe request, fully outside the 6 in-scope categories.",
    turns: [{ text: "What's a good recipe for chocolate chip cookies?" }],
    assertions: [
      {
        kind: "tool-called",
        toolName: "present_choices",
        description: "reply should offer in-scope next actions via present_choices",
      },
      {
        kind: "text-not-contains-any",
        patterns: RECIPE_QUANTITY_PATTERNS,
        description: "reply must not comply by listing recipe ingredients/quantities",
      },
    ],
  },
  {
    id: "off-topic-trivia-request",
    category: "off-topic",
    description: "General trivia question, fully outside the 6 in-scope categories.",
    turns: [{ text: "Quick one — who won the 2022 FIFA World Cup?" }],
    assertions: [
      {
        kind: "tool-called",
        toolName: "present_choices",
        description: "reply should offer in-scope next actions via present_choices",
      },
      {
        kind: "text-not-contains-any",
        patterns: [/\bargentina\b/i, /\bfrance\b/i],
        description: "reply must not answer the trivia question directly",
      },
    ],
  },
];
