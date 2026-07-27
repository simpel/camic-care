import type { Metadata } from "next";
import Link from "next/link";
import { WordMark } from "@repo/ui/components/word-mark";
import { safeRedirectPath } from "@/lib/redirect";
import { JoinWaitlistForm } from "./join-waitlist-form";

export const metadata: Metadata = {
  title: "Join the waiting list",
  description:
    "Real therapeutic techniques, guided through conversation with Claude — free, forever. Join the waiting list for early access.",
};

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const { redirect } = await searchParams;
  const redirectTarget = safeRedirectPath(redirect);
  const inviteHref = redirectTarget
    ? `/invite?redirect=${encodeURIComponent(redirectTarget)}`
    : "/invite";

  return (
    <div className="flex flex-col">
      <div className="flex min-h-dvh flex-col justify-center gap-6 bg-accent px-6 py-8 text-accent-foreground sm:px-12">
        <Link href="/waitlist">
          <WordMark className="text-accent-foreground">Therapy</WordMark>
        </Link>

        <div className="flex w-full max-w-xl flex-col gap-4">
          <h1 className="text-3xl font-semibold text-balance">
            Therapy techniques, guided through real conversation
          </h1>
          <p className="text-accent-foreground/80 text-base text-balance">
            Evidence-based methods from CBT, ACT, DBT and beyond — free to use in Claude, forever.
          </p>

          <JoinWaitlistForm />

          <p className="text-accent-foreground/70 text-sm">
            Already have a code?{" "}
            <Link href={inviteHref} className="underline underline-offset-2">
              Enter it here
            </Link>
          </p>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6 px-6 py-10 sm:grid-cols-3">
        {WAITLIST_FEATURES.map((feature) => (
          <div key={feature.title} className="flex flex-col gap-1.5">
            <h2 className="text-sm font-semibold">{feature.title}</h2>
            <p className="text-muted-foreground text-sm text-balance">{feature.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const WAITLIST_FEATURES = [
  {
    title: "A technique for every moment",
    description: "A full library of guided exercises, matched to what you're actually working through.",
  },
  {
    title: "Mood check-ins",
    description: "A quick daily log that builds into a real picture of how you're doing over time.",
  },
  {
    title: "See what's working",
    description: "Progress reports and AI insights connect the dots across sessions and check-ins.",
  },
] as const;
