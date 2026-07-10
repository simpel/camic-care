import { NextRequest } from "next/server";
import { withMcpAuth } from "better-auth/plugins";
import { mcpHandler, requestContext } from "@repo/mcp";
import { auth } from "@/lib/auth";

// Real auth path: any app user connects an MCP client (Claude Desktop, etc.)
// via OAuth — Better Auth's `mcp()` plugin issues per-user access tokens
// against this same account, discoverable via the /.well-known routes.
// The session's userId is threaded through AsyncLocalStorage so tool
// handlers (e.g. techniques_get) can attribute usage without a wider
// signature change to mcp-handler's request/response contract.
const oAuthGatedHandler = withMcpAuth(auth, (req, session) =>
  requestContext.run({ userId: session.userId }, () => mcpHandler(req)),
);

// Dev-only shortcut for tools without an OAuth flow (e.g. MCP Inspector's
// CLI mode): a shared MCP_API_KEY bearer token. Never enabled in production.
async function handler(req: NextRequest) {
  if (process.env.NODE_ENV !== "production" && process.env.MCP_API_KEY) {
    const apiKey = req.headers.get("authorization")?.replace(/^Bearer /, "");
    if (apiKey === process.env.MCP_API_KEY) {
      return mcpHandler(req);
    }
  }

  return oAuthGatedHandler(req);
}

export { handler as GET, handler as POST, handler as DELETE };
