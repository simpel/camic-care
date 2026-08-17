import { NextRequest } from "next/server";
import { withMcpAuth } from "better-auth/plugins";
import { mcpHandler, requestContext } from "@repo/mcp";
import { prisma } from "@repo/db";
import { hasAccess } from "@repo/db/queries";
import { auth } from "@/lib/auth";

// No MCP tool makes an LLM call on this path (insights are cache-only reads;
// compute runs on the insights-refresh cron) — this headroom is for the
// occasional slow grounding query, well past the platform's 10s default.
export const maxDuration = 120;

// Real auth path: any app user connects an MCP client (Claude Desktop, etc.)
// via OAuth — Better Auth's `mcp()` plugin issues per-user access tokens
// against this same account, discoverable via the /.well-known routes. A
// valid OAuth token only proves the account exists, not that it has app
// access (databaseHooks.user.create no longer rejects an uninvited signup —
// see lib/auth.tsx) — so this is gated on `hasAccess` explicitly, the same
// check apps/web/lib/require-app-access.ts uses for pages, since there's no
// page-level redirect to fall back on for a tool call. The session's userId
// is threaded through AsyncLocalStorage so tool handlers (e.g.
// techniques_get) can attribute usage without a wider signature change to
// mcp-handler's request/response contract.
const oAuthGatedHandler = withMcpAuth(auth, async (req, session) => {
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { email: true },
  });
  if (!user || !(await hasAccess(user.email))) {
    return new Response("Forbidden", { status: 403 });
  }
  return requestContext.run({ userId: session.userId }, () => mcpHandler(req));
});

// Dev-only shortcut for tools without an OAuth flow (e.g. MCP Inspector's
// CLI mode): a shared MCP_API_KEY bearer token. Never enabled in production.
async function handler(req: NextRequest) {
  const { pathname } = new URL(req.url);
  const hasAuth = Boolean(req.headers.get("authorization"));
  const start = Date.now();
  console.log(`[mcp] ${req.method} ${pathname} auth-header=${hasAuth}`);

  if (process.env.NODE_ENV !== "production" && process.env.MCP_API_KEY) {
    const apiKey = req.headers.get("authorization")?.replace(/^Bearer /, "");
    if (apiKey === process.env.MCP_API_KEY) {
      const res = await mcpHandler(req);
      console.log(`[mcp] ${req.method} ${pathname} (api-key) -> ${res.status} (${Date.now() - start}ms)`);
      return res;
    }
  }

  const res = await oAuthGatedHandler(req);
  console.log(`[mcp] ${req.method} ${pathname} (oauth) -> ${res.status} (${Date.now() - start}ms)`);
  return res;
}

export { handler as GET, handler as POST, handler as DELETE };
