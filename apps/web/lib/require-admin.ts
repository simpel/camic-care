import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/**
 * Throws if the current session isn't an admin — callers catch and map to a
 * 403/notFound. Returns the session so callers that need the acting admin's
 * own id (e.g. to guard against self-demotion) don't have to fetch it twice.
 */
export async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.role !== "admin") {
    throw new Error("Forbidden");
  }
  return session;
}
