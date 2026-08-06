import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handlers = toNextJsHandler(auth);

/**
 * The invite-gate rejection (`lib/auth.ts`'s `user.create.before` throwing
 * `APIError("FORBIDDEN", { code: "NOT_INVITED" })`) has a clean redirect for
 * Google — its OAuth callback route catches `APIError` and honors
 * `errorCallbackURL` (see sign-in-form.tsx). The magic-link plugin's
 * `/magic-link/verify` endpoint has no equivalent catch around user
 * creation, so the same rejection would otherwise surface as this route's
 * raw `{code, message}` JSON body instead of landing somewhere a human
 * looks. Detect exactly that shape here and turn it into the same
 * `/sign-in?error=NOT_INVITED` redirect Google gets, rather than patching
 * (or forking) Better Auth's plugin internals to add a redirect it doesn't
 * support for this endpoint.
 */
async function redirectMagicLinkRejection(req: NextRequest, res: Response): Promise<Response> {
  if (res.status !== 403) return res;
  const body = await res.clone().json().catch(() => null);
  if (body?.code !== "NOT_INVITED") return res;
  return NextResponse.redirect(new URL("/sign-in?error=NOT_INVITED", req.url));
}

// Log every Better Auth request (method, path, status, duration) so the MCP
// OAuth steps — register, authorize, token — are traceable in Vercel logs.
// Deliberately logs only the pathname, never the query string, since the
// OAuth params can carry codes/PKCE challenges we don't want in logs.
function withLogging(
  handler: (req: NextRequest) => Promise<Response>,
  method: string,
) {
  return async (req: NextRequest) => {
    const { pathname } = new URL(req.url);
    const start = Date.now();
    try {
      let res = await handler(req);
      if (pathname === "/api/auth/magic-link/verify") {
        res = await redirectMagicLinkRejection(req, res);
      }
      console.log(`[auth] ${method} ${pathname} -> ${res.status} (${Date.now() - start}ms)`);
      return res;
    } catch (err) {
      console.error(`[auth] ${method} ${pathname} threw after ${Date.now() - start}ms`, err);
      throw err;
    }
  };
}

export const GET = withLogging(handlers.GET, "GET");
export const POST = withLogging(handlers.POST, "POST");
