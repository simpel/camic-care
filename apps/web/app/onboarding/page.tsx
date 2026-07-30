import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getOnboardingState } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { OnboardingForm } from "../../src/features/onboarding/onboarding-form";

export const metadata: Metadata = privatePageMetadata({ title: "Welcome" });

export default async function OnboardingPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/sign-in?redirect=%2Fonboarding");
  }
  // Guests never onboard — they use the app as-is until they convert.
  if (session.user.isAnonymous) {
    redirect("/you");
  }

  const state = await getOnboardingState(session.user.id);
  // Already done — don't let a completed user re-run the flow.
  if (state.onboarded) {
    redirect("/you");
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <OnboardingForm defaultName={state.name ?? ""} email={state.email} />
      </div>
    </main>
  );
}
