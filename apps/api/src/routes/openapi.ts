import { Hono } from "hono";
import { registry } from "../tools/registry.js";

export const openapiRouter = new Hono();

openapiRouter.get("/", (c) => {
  const url = new URL(c.req.url);
  const serverUrl = `${url.protocol}//${url.host}`;

  const paths: Record<string, unknown> = {};
  for (const tool of registry.list()) {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const param of tool.parameters) {
      properties[param.name] = { type: param.type, description: param.description };
      if (param.required) required.push(param.name);
    }

    paths[`/tools/${tool.id}/invoke`] = {
      post: {
        operationId: tool.id.replace(/-/g, "_"),
        summary: tool.name,
        description: tool.description,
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
