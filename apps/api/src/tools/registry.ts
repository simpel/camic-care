import type { ToolDefinition, ToolResult, ToolInvokeRequest } from "@therapy/shared";

type ToolHandler = (request: ToolInvokeRequest) => Promise<ToolResult>;

interface RegisteredTool {
  definition: ToolDefinition;
  handler: ToolHandler;
}

class ToolRegistry {
  private tools = new Map<string, RegisteredTool>();
  private handlers = new Map<string, ToolHandler>();

  // Legacy: register with definition (used during transition)
  register(definition: ToolDefinition, handler: ToolHandler): void {
    if (this.tools.has(definition.id) || this.handlers.has(definition.id)) {
      throw new Error(`Tool "${definition.id}" is already registered`);
    }
    this.tools.set(definition.id, { definition, handler });
    this.handlers.set(definition.id, handler);
  }

  // Register handler only — definition comes from DB
  registerHandler(id: string, handler: ToolHandler): void {
    if (this.tools.has(id) || this.handlers.has(id)) {
      throw new Error(`Tool "${id}" is already registered`);
    }
    this.handlers.set(id, handler);
  }

  getHandler(id: string): ToolHandler | undefined {
    return this.handlers.get(id);
  }

  listHandlerIds(): string[] {
    return Array.from(this.handlers.keys());
  }

  // Legacy list methods (used by openapi route — will query DB instead going forward)
  list(): ToolDefinition[] {
    return Array.from(this.tools.values()).map((t) => t.definition);
  }

  listPublic(): ToolDefinition[] {
    return this.list().filter((d) => d.public !== false);
  }

  listInternal(): ToolDefinition[] {
    return this.list().filter((d) => d.public === false);
  }

  get(id: string): RegisteredTool | undefined {
    return this.tools.get(id);
  }

  async invoke(id: string, request: ToolInvokeRequest): Promise<ToolResult> {
    const handler = this.handlers.get(id);
    if (!handler) {
      return {
        toolId: id,
        success: false,
        data: null,
        error: `Tool "${id}" not found`,
      };
    }
    try {
      return await handler(request);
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
