export const dynamic = "force-dynamic";

/**
 * Container liveness, for Docker/Coolify health checks. Deliberately doesn't
 * touch the database: a short Postgres blip would otherwise mark every
 * container unhealthy and take the site out of the proxy.
 */
export function GET() {
  return Response.json({ status: "ok" });
}
