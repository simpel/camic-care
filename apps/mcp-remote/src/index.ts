import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registerAllTools } from "@therapy/mcp-tools";

const API_BASE = process.env["API_BASE_URL"] ?? "http://localhost:3001";

const mcpServer = new McpServer({ name: "therapy-mcp", version: "0.0.1" });
registerAllTools(mcpServer, API_BASE);

const transport = new WebStandardStreamableHTTPServerTransport({
  sessionIdGenerator: undefined, // stateless — no session tracking needed for tool calls
});

await mcpServer.connect(transport);

const app = new Hono();

app.use(
  "/mcp",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "mcp-session-id", "last-event-id"],
    exposeHeaders: ["mcp-session-id"],
  })
);

app.all("/mcp", (c) => transport.handleRequest(c.req.raw));

app.get("/", (c) =>
  c.json({
    name: "therapy-mcp",
    version: "0.0.1",
    endpoint: "/mcp",
    transport: "streamable-http",
  })
);

const PORT = Number(process.env["PORT"] ?? 3002);
serve({ fetch: app.fetch, port: PORT }, () => {
  console.log(`MCP HTTP server on http://localhost:${PORT}/mcp`);
});
