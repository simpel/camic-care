import { type Channel, ToolError, callTool, callerFor, resultSchema, toolsFor } from "@camic/core";
import { createApp, required } from "@camic/server";
import { createMcpProtectedRequestHandler } from "@better-auth/mcp";
import { McpServer, createMcpHandler, fromJsonSchema } from "@modelcontextprotocol/server";
import { z } from "zod";

const MCP_URL = required("MCP_URL");
const issuer = `${required("API_URL")}/auth`;
/** Where to fetch the keys that check tokens, when the API is closer than its public address. */
const jwksUrl = `${process.env.API_INTERNAL_URL || required("API_URL")}/auth/jwks`;

export const app = createApp();

// Where a client without a token learns who can give it one. The only thing here that needs no sign-in.
app.get("/.well-known/oauth-protected-resource/mcp", (c) =>
  c.json({ resource: MCP_URL, authorization_servers: [issuer], bearer_methods_supported: ["header"] }),
);

/** Tells clients what a tool takes, but checks nothing: callTool does, after looking for signs of danger in the text. */
const describe = (schema: z.ZodType) =>
  fromJsonSchema<unknown>(z.toJSONSchema(schema, { io: "input" }) as Parameters<typeof fromJsonSchema>[0], {
    getValidator: () => (input) => ({ valid: true, data: input as never, errorMessage: undefined }),
  });

const handle = createMcpProtectedRequestHandler({ issuer, audience: MCP_URL, jwksUrl }, async (request, claims) => {
  // Our API signs this claim for our own app. Tokens given to other clients can't have it.
  const channel: Channel = claims.channel === "app" ? "app" : "third_party";
  const caller = claims.sub ? await callerFor(claims.sub, channel) : null;
  if (!caller) return Response.json({ error: "no_access" }, { status: 403 });

  // A server per request, holding only what this caller may use: the rest can't be listed or called.
  const handler = createMcpHandler(() => {
    const server = new McpServer({ name: "Camic Care", version: "1.0.0" });
    for (const tool of toolsFor(caller)) {
      server.registerTool(
        tool.name,
        { description: tool.description, inputSchema: describe(tool.input), outputSchema: resultSchema(tool), annotations: { readOnlyHint: tool.readOnly } },
        async (input) => {
          try {
            const result = await callTool(tool.name, input, caller);
            return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
          } catch (error) {
            if (error instanceof ToolError) return { isError: true, content: [{ type: "text", text: error.message }] };
            throw error;
          }
        },
      );
    }
    return server;
  });
  return handler.fetch(request);
});

app.all("/mcp", (c) => handle(c.req.raw));
