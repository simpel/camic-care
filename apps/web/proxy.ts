import { NextRequest, NextResponse } from "next/server";
import { mcpCorsHeaders } from "@/lib/mcp-cors";

export function proxy(req: NextRequest) {
  if (req.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: mcpCorsHeaders(req) });
  }

  const response = NextResponse.next();
  for (const [key, value] of Object.entries(mcpCorsHeaders(req))) {
    response.headers.set(key, value);
  }
  return response;
}

export const config = {
  matcher: ["/api/auth/:path*", "/api/:transport"],
};
