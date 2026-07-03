import { Hono } from "hono";
import { cors } from "hono/cors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registerAllTools } from "@therapy/mcp-tools";

type Bindings = { API_BASE_URL?: string; WEB_BASE_URL?: string };

const app = new Hono<{ Bindings: Bindings }>();

app.use(
  "/mcp",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "mcp-session-id", "last-event-id"],
    exposeHeaders: ["mcp-session-id"],
  })
);

// Proxy discovery from the API but override token_endpoint to MCP's multiplexer.
// The multiplexer handles both anonymous codes and better-auth user codes.
app.get("/.well-known/oauth-authorization-server", async (c) => {
  const origin = new URL(c.req.url).origin;
  const apiBase = c.env.API_BASE_URL ?? "http://localhost:8787";

  const apiMeta = await fetch(`${apiBase}/api/auth/.well-known/oauth-authorization-server`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null) as Record<string, unknown> | null;

  return c.json({
    ...(apiMeta ?? {}),
    issuer: origin,
    token_endpoint: `${origin}/token`,
  });
});

// Redirect to the better-auth mcp() authorize endpoint on the API.
// Better-auth will redirect to /connect if user is not logged in.
app.get("/authorize", (c) => {
  const apiBase = c.env.API_BASE_URL ?? "http://localhost:8787";
  const params = new URLSearchParams(c.req.query() as Record<string, string>);
  return c.redirect(`${apiBase}/api/auth/mcp/authorize?${params.toString()}`);
});

// Token multiplexer: try anonymous exchange first, then better-auth user exchange.
app.post("/token", async (c) => {
  const apiBase = c.env.API_BASE_URL ?? "http://localhost:8787";

  const rawBody = await c.req.text();
  const contentType = c.req.header("Content-Type") ?? "application/json";

  const forwardHeaders = { "Content-Type": contentType };

  // Attempt anonymous code exchange
  const anonRes = await fetch(`${apiBase}/auth/mcp/token`, {
    method: "POST",
    headers: forwardHeaders,
    body: rawBody,
  });

  const anonData = await anonRes.json() as Record<string, unknown>;

  if (anonRes.ok) {
    return c.json(anonData);
  }

  // If the anonymous endpoint says the code doesn't exist, try better-auth
  if (anonData?.error === "Invalid or expired code") {
    const userRes = await fetch(`${apiBase}/api/auth/mcp/token`, {
      method: "POST",
      headers: forwardHeaders,
      body: rawBody,
    });
    return c.json(await userRes.json(), userRes.status as 200 | 400 | 401);
  }

  return c.json(anonData, anonRes.status as 200 | 400 | 401);
});

// MCP protocol endpoint — pass the Bearer token to all API tool calls.
app.all("/mcp", async (c) => {
  const apiBase = c.env.API_BASE_URL ?? "http://localhost:8787";
  const accessToken = c.req.header("Authorization")?.replace("Bearer ", "");

  const mcpServer = new McpServer({ name: "therapy-mcp", version: "0.0.1" });
  await registerAllTools(mcpServer, apiBase, { accessToken });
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
    auth: "oauth2",
  })
);

export default app;
