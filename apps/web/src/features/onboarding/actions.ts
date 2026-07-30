"use server";

import { headers } from "next/headers";
import { completeOnboarding, type ReportCadenceChoice, type CheckinCadenceChoice } from "@repo/db/queries";
import { auth } from "@/lib/auth";

const REPORT_CADENCES: ReportCadenceChoice[] = ["weekly", "monthly", "off"];
const CHECKIN_CADENCE_CHOICES: CheckinCadenceChoice[] = ["off", "daily", "weekly"];

export type OnboardingActionState = { error: string } | null;

export type CompleteOnboardingArgs = {
  name: string;
  reportCadence: ReportCadenceChoice;
  checkinCadence: CheckinCadenceChoice;
};

/**
 * Persist the on-site onboarding for the current user. Server-authoritative:
 * re-checks the session (and that it isn't anonymous — guests never onboard)
 * and re-validates every field rather than trusting the client. Returns an
 * error string on failure; the caller redirects on success.
 */
export async function submitOnboarding(
  args: CompleteOnboardingArgs,
): Promise<OnboardingActionState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: "You need to be signed in." };
  if (session.user.isAnonymous) {
    return { error: "Create a real account before setting up your profile." };
  }

  const name = args.name?.trim();
  if (!name) return { error: "Please enter your name." };
  if (name.length > 100) return { error: "That name is too long." };

  if (!REPORT_CADENCES.includes(args.reportCadence)) {
    return { error: "Pick a valid report frequency." };
  }

  if (!CHECKIN_CADENCE_CHOICES.includes(args.checkinCadence)) {
    return { error: "Pick a valid check-in email frequency." };
  }

  await completeOnboarding(session.user.id, {
    name,
    reportCadence: args.reportCadence,
    checkinCadence: args.checkinCadence,
  });

  return null;
}
