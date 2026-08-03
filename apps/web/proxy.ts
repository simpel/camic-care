import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { PATHNAME_HEADER, safeRedirectPath } from "@/lib/redirect";
import { SITE_ACCESS_COOKIE, verifySiteAccessToken } from "@/lib/site-access";

// proxy.ts (Next 16's renamed middleware.ts) always runs on the Node.js
// runtime, so the gate check below and lib/site-access.ts can use
// node:crypto directly — the same HMAC approach as the claim token in
// packages/db/src/queries/profile.ts.

// Pre-launch gate: every page route is dark until a visitor has either an
// existing Better Auth session or has redeemed an invite code on /waitlist.
// Deliberately no bypass for /sign-in — it lets anyone self-serve a brand-new
// account
// (guest mode, or a magic-link/Google signup for any email, since
// lib/auth.ts sets no disableSignUp), so leaving it open would let a
// visitor route around the waitlist entirely. An existing session always
// bypasses the gate (covers admins, paid/free users, and guests), so this
// only affects visitors who have neither a session nor the cookie.
//
// `/` is also open to logged-out, code-less visitors now: instead of a
// server redirect to /waitlist, the startpage composer itself shows
// `JoinWaitlistDialog` (waitlist / invite-code / login) the moment they try
// to send — same gate, but the message they typed survives it instead of
// being lost to a full navigation. Exact-match only (`pathname === "/"`),
// so every other route stays gated.
//
// /learn is also open to logged-out visitors: it's public educational
// content (shared by the homepage, pricing page, and report emails — see
// lib/learn.ts) rather than product surface, so gating it behind the
// waitlist only cost SEO/shareability for no access-control benefit.
//
// /areas and /techniques are open for the same reason: the technique
// library (linked from the startpage's feature grid) is read-only
// reference content, not product surface — gating it just hid it from
// search/social and forced a waitlist detour on a link that promises to
// be free to read.
//
// The dynamically-generated icon/OG/Twitter images (app/icon.tsx,
// app/apple-icon.tsx, app/opengraph-image.tsx, app/twitter-image.tsx) are
// also listed here: the matcher below only excludes paths containing a
// literal dot, but Next serves these at extension-less URLs
// (e.g. /icon?<hash>), so without this they'd 307 to /waitlist for exactly
// the visitors who need them most — search crawlers and social-media
// unfurl bots, which never carry a session or the site-access cookie.
const GATE_BYPASS_PATHS = [
  "/",
  "/waitlist",
  "/invite",
  "/privacy",
  "/learn",
  "/areas",
  "/techniques",
  "/icon",
  "/apple-icon",
  "/opengraph-image",
  "/twitter-image",
];

function bypassesGate(pathname: string): boolean {
  return GATE_BYPASS_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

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

  if (!bypassesGate(pathname)) {
    const hasSession = getSessionCookie(req) !== null;
    const hasSiteAccess = verifySiteAccessToken(req.cookies.get(SITE_ACCESS_COOKIE)?.value);
    if (!hasSession && !hasSiteAccess) {
      const url = req.nextUrl.clone();
      url.pathname = "/waitlist";
      const redirectTarget = safeRedirectPath(pathname + req.nextUrl.search);
      url.search = redirectTarget ? `?redirect=${encodeURIComponent(redirectTarget)}` : "";
      return NextResponse.redirect(url);
    }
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
