import { type NextRequest, NextResponse } from "next/server";
import { STATS } from "./lib/stats.ts";

const dev = process.env.NODE_ENV === "development";

/** Lets only our own scripts run. Next.js reads the nonce from the header and puts it on its scripts. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const stats = request.nextUrl.pathname.startsWith("/admin") ? "" : STATS.origin;
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    `connect-src 'self' ${stats}`,
    // The waiting list form is answered with a redirect to the site's public address.
    `form-action 'self' ${process.env.SITE_URL ?? ""}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = { matcher: "/((?!_next/static|symbol.png).*)" };
