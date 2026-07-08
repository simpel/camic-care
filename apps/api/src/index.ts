import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import "./tools/therapy-orchestrator.js";
import "./tools/progress-check-in.js";
import "./tools/explain-technique.js";

import { openapiRouter } from "./routes/openapi.js";
import { toolsRouter } from "./routes/tools.js";
import { schoolsRouter } from "./routes/schools.js";
import toolsAdminRouter from "./routes/admin/tools.js";
import analyticsRouter from "./routes/admin/analytics.js";
import schoolsAdminRouter from "./routes/admin/schools.js";
import categoriesAdminRouter from "./routes/admin/categories.js";
import seedAdminRouter from "./routes/admin/seed.js";
import historyRouter from "./routes/history.js";
import meRouter from "./routes/me.js";
import { authGuard } from "./middleware/authGuard.js";
import { identityMiddleware } from "./middleware/identity.js";
import { createAuth } from "./auth.js";
import { oAuthDiscoveryMetadata, oAuthProtectedResourceMetadata, withMcpAuth } from "better-auth/plugins";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { registerAllTools, type ApiFetch } from "@therapy/mcp-tools";
import { eq } from "drizzle-orm";
import { getDb, user as userTable } from "@therapy/db";

const app = new Hono<{ Bindings: Env }>();

app.use("*", logger());

// CORS is split by surface. The MCP endpoint and the OAuth/discovery endpoints
// are public and read cross-origin by MCP clients, so they allow any origin
// without credentials and expose the auth/session headers clients need.
// Everything else is the cookie-authenticated app API, locked to the web origin.
const isPublicPath = (path: string) =>
  path === "/mcp" ||
  path.startsWith("/mcp/") ||
  path.startsWith("/.well-known/") ||
  path.startsWith("/api/auth/mcp");

app.use("*", (c, next) => {
  if (isPublicPath(new URL(c.req.url).pathname)) {
    return cors({
      origin: "*",
      allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "mcp-session-id", "last-event-id"],
      exposeHeaders: ["mcp-session-id", "WWW-Authenticate"],
    })(c, next);
  }
  return cors({
    origin: c.env.WEB_ORIGIN ?? "http://localhost:4321",
    credentials: true,
  })(c, next);
});

// OAuth discovery served at the ROOT well-known paths — this is where RFC 8414
// (authorization server) and RFC 9728 (protected resource) clients look, given
// the issuer is the bare origin. better-auth otherwise only mounts these under
// /api/auth, which spec-compliant clients never probe.
const withAuth = (c: { env: Env; req: { url: string; raw: Request } }) =>
  createAuth(c.env, c.env.WEB_ORIGIN ?? new URL(c.req.url).origin);

app.get("/.well-known/oauth-authorization-server", (c) =>
  oAuthDiscoveryMetadata(withAuth(c))(c.req.raw)
);
app.get("/.well-known/oauth-protected-resource", (c) =>
  oAuthProtectedResourceMetadata(withAuth(c))(c.req.raw)
);
// RFC 9728 §3.1 path-suffixed variant for the /mcp resource.
app.get("/.well-known/oauth-protected-resource/mcp", (c) =>
  oAuthProtectedResourceMetadata(withAuth(c))(c.req.raw)
);

// MCP protocol endpoint. This worker is both the OAuth 2.1 authorization server
// (better-auth) and the resource server, so token validation happens in-process
// via withMcpAuth — it returns a spec-compliant 401 + WWW-Authenticate challenge
// (RFC 9728) when the bearer token is missing/invalid. Tool calls are dispatched
// back through this same Hono app so no network hop or separate worker is needed.
app.all("/mcp", async (c) => {
  const apiOrigin = new URL(c.req.url).origin;
  const auth = createAuth(c.env, c.env.WEB_ORIGIN ?? apiOrigin);
  const handler = withMcpAuth(auth, async (req) => {
    const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");
    const selfFetch: ApiFetch = async (path, init) => app.request(path, init, c.env, c.executionCtx);
    const server = new McpServer({ name: "therapy-mcp", version: "0.0.1" });
    await registerAllTools(server, selfFetch, { accessToken, webBaseUrl: c.env.WEB_ORIGIN });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    return transport.handleRequest(req);
  });
  const response = await handler(c.req.raw);
  // better-auth points WWW-Authenticate at its internal /api/auth path; rewrite
  // to our RFC 9728-compliant endpoint so clients discover the correct resource.
  if (response.status === 401) {
    const headers = new Headers(response.headers);
    headers.set("WWW-Authenticate", `Bearer resource_metadata="${apiOrigin}/.well-known/oauth-protected-resource/mcp"`);
    return new Response(response.body, { status: 401, headers });
  }
  return response;
});

app.get("/health", (c) => c.json({ status: "ok" }));

app.use("/api/me/identity", identityMiddleware());
app.get("/api/me/identity", async (c) => {
  const identity = c.get("identity");
  if (!identity || identity.type !== "user") {
    return c.json({ error: "Unauthorized" }, 401);
  }
  if (!c.env.DB) return c.json({ error: "Database unavailable" }, 500);
  const db = getDb(c.env.DB);
  const [row] = await db
    .select({ name: userTable.name, email: userTable.email, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, identity.userId))
    .limit(1);
  if (!row) return c.json({ error: "User not found" }, 404);
  return c.json({ name: row.name, email: row.email, role: row.role });
});

app.route("/openapi.json", openapiRouter);
app.route("/tools", toolsRouter);
app.route("/schools", schoolsRouter);
app.route("/history", historyRouter);
app.route("/api/me", meRouter);
// When a client sends prompt=consent, better-auth auto-approves with an existing
// session and never shows the connect page. Force a redirect so the user always
// sees an explicit consent step before the code is issued.
app.get("/api/auth/mcp/authorize", (c) => {
  const url = new URL(c.req.url);
  if (url.searchParams.get("prompt") === "consent") {
    const webOrigin = c.env.WEB_ORIGIN ?? url.origin;
    return c.redirect(`${webOrigin}/connect?${url.searchParams.toString()}`);
  }
  const baseURL = c.env.WEB_ORIGIN ?? url.origin;
  return createAuth(c.env, baseURL).handler(c.req.raw);
});
app.on(["GET", "POST"], ["/auth/*", "/api/auth/*"], (c) => {
  const baseURL = c.env.WEB_ORIGIN ?? new URL(c.req.url).origin;
  return createAuth(c.env, baseURL).handler(c.req.raw);
});
app.use("/api/admin/tools", authGuard());
app.route("/api/admin/tools", toolsAdminRouter);
app.use("/api/admin/analytics", authGuard());
app.route("/api/admin/analytics", analyticsRouter);
app.use("/api/admin/schools", authGuard());
app.route("/api/admin/schools", schoolsAdminRouter);
app.use("/api/admin/categories", authGuard());
app.route("/api/admin/categories", categoriesAdminRouter);
app.use("/api/admin/seed", authGuard());
app.route("/api/admin/seed", seedAdminRouter);

export default app;
