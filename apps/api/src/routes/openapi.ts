import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { getDb, tools, toolParameters } from "@therapy/db";

type Bindings = { DB: D1Database };

export const openapiRouter = new Hono<{ Bindings: Bindings }>();

openapiRouter.get("/", async (c) => {
  const url = new URL(c.req.url);
  const serverUrl = `${url.protocol}//${url.host}`;

  const db = getDb(c.env.DB);
  const allTools = await db.select().from(tools).where(eq(tools.enabled, 1));
  const allParams = await db.select().from(toolParameters);

  const paramsByTool = new Map<string, typeof allParams>();
  for (const p of allParams) {
    const list = paramsByTool.get(p.toolId) ?? [];
    list.push(p);
    paramsByTool.set(p.toolId, list);
  }

  const paths: Record<string, unknown> = {};
  for (const tool of allTools) {
    const params = (paramsByTool.get(tool.id) ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const param of params) {
      properties[param.name] = { type: param.type, description: param.description };
      if (param.required) required.push(param.name);
    }

    paths[`/tools/${tool.id}/invoke`] = {
      post: {
        operationId: tool.id.replace(/-/g, "_"),
        summary: tool.name,
        description: tool.mcpDescription ?? tool.headline ?? tool.name,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  args: {
                    type: "object",
                    properties,
                    ...(required.length > 0 ? { required } : {}),
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Tool executed successfully",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    toolId: { type: "string" },
                    success: { type: "boolean" },
                    data: {},
                    error: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    };
  }

  return c.json({
    openapi: "3.1.0",
    info: {
      title: "Therapy Tools API",
      description:
        "AI tool catalogue. Use as a ChatGPT Custom GPT Action by pointing to this spec URL.",
      version: "0.0.1",
    },
    servers: [{ url: serverUrl }],
    paths,
  });
});
