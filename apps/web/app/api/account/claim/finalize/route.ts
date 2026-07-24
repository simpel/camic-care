import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { claimProfile } from "@repo/db/queries";
import { auth } from "@/lib/auth";

function redirectTo(path: string, request: Request): NextResponse {
  return NextResponse.redirect(new URL(path, request.url));
}

/**
 * Destination the claim flow's Google / magic-link sign-in hands off to (as
 * its callbackURL) — by the time this runs the click has already established a
 * real session. It attaches that just-authenticated login to the guest's
 * profile named by the claim token, then routes onward.
 *
 * `claimProfile` only merges when the newly-signed-in user's own profile is
 * empty, so signing in with an email that already has a real account never
 * touches that account's data — it just lands them on their existing account.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    // Not signed in yet (e.g. a stale hit) — send them back to the claim page.
    return redirectTo(token ? `/claim?token=${encodeURIComponent(token)}` : "/sign-in", request);
  }
  if (!token) {
    return redirectTo("/you", request);
  }

  const result = await claimProfile(session.user.id, token);
  switch (result) {
    case "ok":
      // Now on the guest profile (onboardedAt still null) — the /you layout
      // routes them through onboarding to set their name + email preferences.
      return redirectTo("/you", request);
    case "existing-account":
      // They signed into an account that already has data; leave it untouched.
      return redirectTo("/you?claimed=existing", request);
    case "invalid":
    default:
      return redirectTo("/you?claimed=invalid", request);
  }
}
