import type { Relationship } from "@therapy/shared";

export interface ToolOverride {
  tools: [string, string];
  type: Relationship;
  reason: string;
}

// Flat list of tool-pair exceptions that differ from their school-level defaults.
// Adding a new tool never requires touching this file unless it has an unusual exception.
// Removing a tool: delete its file, then grep this file for its ID — one place to clean up.
export const TOOL_OVERRIDES: ToolOverride[] = [
  {
    tools: ["systematic-desensitization", "grounding-techniques"],
    type: "caution",
    reason:
      "Systematic desensitisation deliberately induces anxiety to extinguish fear; grounding techniques aim to reduce arousal. Alternating them in the same session without clinical framing can confuse the nervous system's threat response.",
  },
];
