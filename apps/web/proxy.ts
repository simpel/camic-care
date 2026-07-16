import { NextRequest, NextResponse } from "next/server";
import { mcpCorsHeaders } from "@/lib/mcp-cors";
import { PATHNAME_HEADER } from "@/lib/redirect";

export function proxy(req: NextRequest) {
  const isApi = req.nextUrl.pathname.startsWith("/api/");

  // CORS preflight only applies to the API routes below.
  if (isApi && req.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: mcpCorsHeaders(req) });
  }

  // Expose the current path (+ query) to server components so authed
  // layouts/pages can redirect an unauthenticated visitor to /sign-in and
  // send them back here after login. Server components have no other way to
  // read the incoming pathname.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(PATHNAME_HEADER, req.nextUrl.pathname + req.nextUrl.search);

  const response = NextResponse.next({ request: { headers: requestHeaders } });

  if (isApi) {
    for (const [key, value] of Object.entries(mcpCorsHeaders(req))) {
      response.headers.set(key, value);
    }
  }
  return response;
}

export const config = {
  matcher: [
    "/api/auth/:path*",
    "/api/:transport",
    "/dashboard/:path*",
    "/admin/:path*",
    "/techniques/:path*",
  ],
};
