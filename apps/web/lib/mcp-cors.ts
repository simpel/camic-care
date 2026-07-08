import { NextRequest } from "next/server";

// Origins allowed to make credentialed cross-origin requests to the OAuth
// endpoints MCP clients use (token exchange, dynamic client registration,
// the MCP transport route). Real MCP clients (Claude Desktop, mcp-remote)
// run as local processes and never hit CORS at all — this exists purely so
// browser-based tools (MCP Inspector's "Direct" connection mode) can test
// against a local dev server. Better Auth's Next.js adapter doesn't emit
// CORS headers itself, so this is applied in middleware.ts.
const ALLOWED_ORIGINS = new Set(
  [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NODE_ENV !== "production" ? "http://localhost:6274" : undefined,
  ].filter((origin): origin is string => Boolean(origin)),
);

export function mcpCorsHeaders(req: NextRequest) {
  const origin = req.headers.get("origin");
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : "";

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id",
    "Access-Control-Expose-Headers": "Mcp-Session-Id",
    Vary: "Origin",
  };
  if (allowOrigin) {
    headers["Access-Control-Allow-Origin"] = allowOrigin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}
