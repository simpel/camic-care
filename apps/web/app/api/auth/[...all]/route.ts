import { type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handlers = toNextJsHandler(auth);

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
      const res = await handler(req);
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
