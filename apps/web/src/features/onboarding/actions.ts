"use server";

import { headers } from "next/headers";
import { completeOnboarding } from "@repo/db/queries";
import { auth } from "@/lib/auth";

// Fixed defaults written at onboarding completion — the wizard no longer asks
// for cadences (nobody has an opinion on them before they've used the app).
// Both stay editable from /profile/settings. See issue #120.
const DEFAULT_REPORT_CADENCE = "weekly" as const;
const DEFAULT_CHECKIN_CADENCE = "off" as const;

export type OnboardingActionState = { error: string } | null;

export type CompleteOnboardingArgs = {
  name: string;
};

/**
 * Persist the on-site onboarding for the current user. Server-authoritative:
 * re-checks the session and re-validates the name rather than trusting the
 * client. Returns an error string on failure; the caller redirects on success.
 */
export async function submitOnboarding(
  args: CompleteOnboardingArgs,
): Promise<OnboardingActionState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "You need to be signed in." };

  const name = args.name?.trim();
  if (!name) return { error: "Please enter your name." };
  if (name.length > 100) return { error: "That name is too long." };

  await completeOnboarding(session.user.id, {
    name,
    reportCadence: DEFAULT_REPORT_CADENCE,
    checkinCadence: DEFAULT_CHECKIN_CADENCE,
  });

  return null;
}
