import { Hono } from "hono";
import { cors } from "hono/cors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registerAllTools } from "@therapy/mcp-tools";

type Bindings = {
  API: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
  WEB_BASE_URL?: string;
};

function makeApiFetch(env: Bindings) {
  return (path: string, init?: RequestInit) =>
    env.API
      ? env.API.fetch(`https://internal${path}`, init)
      : fetch(`http://localhost:8787${path}`, init);
}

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
  const apiFetch = makeApiFetch(c.env);

  const apiMeta = await apiFetch('/api/auth/.well-known/oauth-authorization-server')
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
  const params = new URLSearchParams(c.req.query() as Record<string, string>);
  // Service binding has no public URL — redirect must go through the API's public route
  const apiPublicBase = "https://therapy.joelsanden.se";
  return c.redirect(`${apiPublicBase}/api/auth/mcp/authorize?${params.toString()}`);
});

// Forward all token exchanges to better-auth's mcp() token endpoint.
// All tokens (user and anonymous) are now issued by better-auth.
app.post("/token", async (c) => {
  const apiFetch = makeApiFetch(c.env);
  const rawBody = await c.req.text();
  const contentType = c.req.header("Content-Type") ?? "application/json";

  const res = await apiFetch('/api/auth/mcp/token', {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: rawBody,
  });

  return c.json(await res.json(), res.status as 200 | 400 | 401);
});

// MCP protocol endpoint — pass the Bearer token to all API tool calls.
app.all("/mcp", async (c) => {
  const accessToken = c.req.header("Authorization")?.replace("Bearer ", "");

  const mcpServer = new McpServer({ name: "therapy-mcp", version: "0.0.1" });
  await registerAllTools(mcpServer, makeApiFetch(c.env), { accessToken, webBaseUrl: c.env.WEB_BASE_URL });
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
