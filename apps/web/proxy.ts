import { NextRequest, NextResponse } from "next/server";
import { PATHNAME_HEADER } from "@/lib/redirect";

// The MCP OAuth + transport endpoints must be reachable cross-origin by
// browser-based MCP clients (claude.ai) and the OAuth discovery flow. Better
// Auth already sets `Access-Control-Allow-Origin: *` on the actual responses
// (register / authorize / token / discovery); we only need to answer the CORS
// preflight the same way. These endpoints authenticate with a bearer token or
// PKCE, never cookies, so a wildcard origin (no credentials) is correct and
// safe. Everything else under /api/auth (sign-in, session, …) is credentialed
// and stays same-origin — it gets no CORS headers on purpose.
const MCP_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

function isMcpPath(pathname: string) {
  // /api/auth/mcp/* (OAuth: register, authorize, token) and /api/mcp (the
  // transport route, mounted as /api/[transport]).
  return pathname.startsWith("/api/auth/mcp/") || pathname.startsWith("/api/mcp");
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isMcpPath(pathname)) {
    if (req.method === "OPTIONS") {
      return new NextResponse(null, { status: 204, headers: MCP_CORS_HEADERS });
    }
    const response = NextResponse.next();
    for (const [key, value] of Object.entries(MCP_CORS_HEADERS)) {
      response.headers.set(key, value);
    }
    return response;
  }

  // Page routes: expose the current path (+ query) so authed layouts/pages
  // can redirect an unauthenticated visitor to /sign-in and send them back
  // here after login. Server components have no other way to read it.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(PATHNAME_HEADER, pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/api/auth/mcp/:path*",
    "/api/:transport",
    "/dashboard/:path*",
    "/admin/:path*",
    "/techniques/:path*",
  ],
};
