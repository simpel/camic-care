import { Hono } from "hono";
import { cors } from "hono/cors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registerAllTools } from "@therapy/mcp-tools";

type Bindings = { API_BASE_URL?: string };

const app = new Hono<{ Bindings: Bindings }>();

app.use(
  "/mcp",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "mcp-session-id", "last-event-id"],
    exposeHeaders: ["mcp-session-id"],
  })
);

app.all("/mcp", async (c) => {
  const apiBase = c.env.API_BASE_URL ?? "http://localhost:3001";
  const mcpServer = new McpServer({ name: "therapy-mcp", version: "0.0.1" });
  registerAllTools(mcpServer, apiBase);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  await mcpServer.connect(transport);
  return transport.handleRequest(c.req.raw);
});

app.get("/", (c) =>
  c.json({
    name: "therapy-mcp",
    version: "0.0.1",
    endpoint: "/mcp",
    transport: "streamable-http",
  })
);

export default app;
