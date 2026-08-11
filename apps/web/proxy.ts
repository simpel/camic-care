import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";

// Route prefixes that require a session. Every page under these still runs
// its own authoritative `auth.api.getSession()` check (see apps/web/CLAUDE.md
// — this cookie check is optimistic only, per Better Auth's own docs: it
// proves a session cookie exists, not that it's still valid). What it buys
// is redirecting *before* the root layout (and its header/avatar) ever
// renders — a middleware redirect is a real HTTP 3xx, so the client treats
// it as a fresh navigation instead of the soft-nav segment swap that leaves
// a shared layout like the header mounted from a stale, pre-expiry render.
// Without this, an expired-session visitor could see the header's avatar
// (last rendered before expiry) right up until the page-level check bounces
// them to /sign-in.
const PROTECTED_PREFIXES = ["/account", "/history", "/sessions"];

function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

// proxy.ts (Next 16's renamed middleware.ts) used to also gate every page
// behind a redeemed-invite cookie (see git history — the site-access gate).
// That's gone: the invite gate is now enforced at actual account-creation
// time (lib/auth.ts's `user.create.before` hook), not at page-visit time.
// `PROTECTED_PREFIXES` above is a narrower, session-only gate covering just
// `/account/*`, `/history`, `/sessions/*` — `/you` deliberately isn't in it:
// logged-out visitors there redirect to `/` (the shared logged-in/out
// landing), not `/sign-in`, so there's no stale-authed-header flash to guard
// against. Every page under a protected prefix still does its own
// `auth.api.getSession` check and redirects to `/sign-in` itself — that
// remains the actual security boundary; this middleware only short-circuits
// the no-cookie case earlier.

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

  if (isProtectedPath(pathname) && !getSessionCookie(req)) {
    return NextResponse.redirect(new URL(signInUrl(pathname + req.nextUrl.search), req.url));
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
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
