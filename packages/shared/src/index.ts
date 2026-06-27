export interface ToolParameter {
  name: string;
  type: "string" | "number" | "boolean" | "object" | "array";
  description: string;
  required: boolean;
}

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  parameters: ToolParameter[];
}

export interface ToolResult {
  toolId: string;
  success: boolean;
  data: unknown;
  error?: string;
}

export interface ToolInvokeRequest {
  args: Record<string, unknown>;
}
