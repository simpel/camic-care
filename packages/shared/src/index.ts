export * from "./tool-contracts/explain-technique.js";
export * from "./tool-contracts/progress-check-in.js";
export * from "./tool-contracts/therapy-orchestrator.js";

export interface ToolParameter {
  name: string;
  type: "string" | "number" | "boolean" | "object" | "array";
  description: string;
  required: boolean;
}

export type TopicTag =
  | 'work-stress'
  | 'anxiety'
  | 'relationships'
  | 'grief'
  | 'self-worth'
  | 'trauma'
  | 'depression'
  | 'life-direction'
  | 'anger'
  | 'other'

export type TherapySchool =
  | "CBT"
  | "Psychodynamic"
  | "Humanistic"
  | "ACT"
  | "DBT"
  | "Behavioral"
  | "Mindfulness"
  | "Somatic"
  | "Narrative"
  | "SFBT"
  | "Meta";

export type Relationship = "compatible" | "incompatible" | "caution" | "neutral";

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  parameters: ToolParameter[];
  school?: TherapySchool;
  intensity?: "low" | "medium" | "high";
  sessionPhase?: "opening" | "exploration" | "intervention" | "consolidation";
  /** When false the tool is internal — invocable but hidden from public listings. Defaults to true. */
  public?: boolean;
}

export interface ToolResult {
  toolId: string;
  success: boolean;
  data: unknown;
  error?: string;
}

export interface ToolInvokeRequest {
  args: Record<string, unknown>;
  env?: Record<string, unknown>;
}
