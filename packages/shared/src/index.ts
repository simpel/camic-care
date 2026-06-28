export interface ToolParameter {
  name: string;
  type: "string" | "number" | "boolean" | "object" | "array";
  description: string;
  required: boolean;
}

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
