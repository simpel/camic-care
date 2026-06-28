import type { ToolDefinition, ToolResult, ToolInvokeRequest } from "@therapy/shared";

type ToolHandler = (request: ToolInvokeRequest) => Promise<ToolResult>;

interface RegisteredTool {
  definition: ToolDefinition;
  handler: ToolHandler;
}

class ToolRegistry {
  private tools = new Map<string, RegisteredTool>();

  register(definition: ToolDefinition, handler: ToolHandler): void {
    if (this.tools.has(definition.id)) {
      throw new Error(`Tool "${definition.id}" is already registered`);
    }
    this.tools.set(definition.id, { definition, handler });
  }

  list(): ToolDefinition[] {
    return Array.from(this.tools.values()).map((t) => t.definition);
  }

  listPublic(): ToolDefinition[] {
    return this.list().filter((d) => d.public !== false);
  }

  get(id: string): RegisteredTool | undefined {
    return this.tools.get(id);
  }

  async invoke(id: string, request: ToolInvokeRequest): Promise<ToolResult> {
    const tool = this.tools.get(id);
    if (!tool) {
      return {
        toolId: id,
        success: false,
        data: null,
        error: `Tool "${id}" not found`,
      };
    }
    try {
      return await tool.handler(request);
    } catch (err) {
      return {
        toolId: id,
        success: false,
        data: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

export const registry = new ToolRegistry();
