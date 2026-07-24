import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getOnboardingState } from "@repo/db/queries";
import { auth } from "@/lib/auth";

/**
 * Gate for the signed-in app area. A real (non-anonymous) user who hasn't
 * finished the two-step onboarding is routed there first — this is also what
 * catches a guest the moment they convert to a real account (their profile's
 * onboardedAt is still null). Guests and not-signed-in visitors fall through:
 * the individual pages handle their own auth/paywall states.
 */
export default async function YouLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session && !session.user.isAnonymous) {
    const { onboarded } = await getOnboardingState(session.user.id);
    if (!onboarded) {
      redirect("/onboarding");
    }
  }
  return <>{children}</>;
}
