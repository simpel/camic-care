import { Hono } from "hono";
import { cors } from "hono/cors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registerAllTools } from "@therapy/mcp-tools";

type Bindings = { API_BASE_URL?: string; WEB_BASE_URL?: string };

const app = new Hono<{ Bindings: Bindings }>();

// CORS for the /mcp endpoint — allow Authorization header for token-based auth
app.use(
  "/mcp",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "mcp-session-id", "last-event-id"],
    exposeHeaders: ["mcp-session-id"],
  })
);

// OAuth 2.0 metadata discovery — Claude uses this to find auth endpoints
app.get("/.well-known/oauth-authorization-server", (c) => {
  const origin = new URL(c.req.url).origin;
  return c.json({
    issuer: origin,
    authorization_endpoint: `${origin}/authorize`,
    token_endpoint: `${origin}/token`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
  });
});

// Step 1 of OAuth: redirect the user to the web app's /connect page
app.get("/authorize", (c) => {
  const webBase = c.env.WEB_BASE_URL ?? "http://localhost:4321";
  const { redirect_uri, state, client_id, code_challenge, code_challenge_method } = c.req.query();
  const params = new URLSearchParams();
  if (redirect_uri) params.set("redirect_uri", redirect_uri);
  if (state) params.set("state", state);
  if (client_id) params.set("client_id", client_id);
  if (code_challenge) params.set("code_challenge", code_challenge);
  if (code_challenge_method) params.set("code_challenge_method", code_challenge_method);
  return c.redirect(`${webBase}/connect?${params.toString()}`);
});

// Step 2 of OAuth: exchange authorization code for access token (proxy to API)
app.post("/token", async (c) => {
  const apiBase = c.env.API_BASE_URL ?? "http://localhost:3001";
  const body = await c.req.json().catch(() => ({}));
  const res = await fetch(`${apiBase}/auth/mcp/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return c.json(await res.json(), res.status as 200 | 400 | 401);
});

// MCP protocol endpoint — forward the Bearer token to all tool API calls
app.all("/mcp", async (c) => {
  const apiBase = c.env.API_BASE_URL ?? "http://localhost:3001";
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
