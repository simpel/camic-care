import { startProfileUpgrade } from "@repo/db/queries";
import { requestContext } from "./request-context";
import { siteUrl } from "./site-url";

export type UpgradeAccountResult =
  | { status: "ok"; url: string }
  | { status: "already-registered" };

/**
 * Start the "save/upgrade this guest account" flow for the calling user.
 * Returns a one-time claim URL to hand back to the user in chat — opening it
 * in any browser lets them attach an email/Google login to this same profile
 * (keeping all their history), even if they've never visited the site. Returns
 * `already-registered` for a user who isn't an anonymous guest. `null` when
 * there's no authenticated user on the request.
 */
export async function upgradeAccount(): Promise<UpgradeAccountResult | null> {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;

  const result = await startProfileUpgrade(userId);
  if (result.status === "no-user") return null;
  if (result.status === "already-registered") return { status: "already-registered" };

  return {
    status: "ok",
    url: siteUrl(`/claim?token=${encodeURIComponent(result.token)}`),
  };
}
