import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildHeaders, type IdentityOptions } from "../client.js";

interface MethodParam {
  name: string;
  label: string;
  type: string;
  description: string | null;
  required: number;
  placeholder: string | null;
}

interface DbMethod {
  id: string;
  name: string;
  mcpDescription?: string | null;
  parameters?: MethodParam[];
}

export function registerDbMethodTool(
  server: McpServer,
  apiBaseUrl: string,
  identity: IdentityOptions | undefined,
  method: DbMethod
): void {
  const schemaShape: Record<string, z.ZodTypeAny> = {};

  for (const param of method.parameters ?? []) {
    if (param.name === "sessionId") {
      schemaShape["sessionId"] = z
        .string()
        .optional()
        .describe("Optional anonymous session ID for progress tracking");
      continue;
    }

    let field: z.ZodTypeAny;
    switch (param.type) {
      case "number":
        field = z.number();
        break;
      case "boolean":
        field = z.boolean();
        break;
      default:
        field = z.string();
    }

    if (!param.required) field = field.optional();
    if (param.description) field = field.describe(param.description);

    schemaShape[param.name] = field;
  }

  // Always include sessionId if not already defined
  if (!schemaShape["sessionId"]) {
    schemaShape["sessionId"] = z
      .string()
      .optional()
      .describe("Optional anonymous session ID for progress tracking");
  }

  const description =
    method.mcpDescription ??
    `Runs the ${method.name} therapeutic method and returns a complete session guide.`;

  server.tool(method.id, description, schemaShape, async (args) => {
    const response = await fetch(`${apiBaseUrl}/tools/${method.id}/invoke`, {
      method: "POST",
      headers: buildHeaders(identity),
      body: JSON.stringify({ args }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        return {
          content: [
            {
              type: "text",
              text: "Authentication required. Please authenticate with the Therapy MCP server to use this tool.",
            },
          ],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: "text",
            text: `Error invoking ${method.name}: ${await response.text()}`,
          },
        ],
        isError: true,
      };
    }

    const result = (await response.json()) as {
      success: boolean;
      data: { prompt: string } | null;
      error?: string;
    };

    if (!result.success || !result.data) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${result.error ?? "Unknown error"}`,
          },
        ],
        isError: true,
      };
    }

    return {
      content: [{ type: "text", text: result.data.prompt }],
    };
  });
}
