import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { WordMark } from "@repo/ui/components/word-mark";
import { safeRedirectPath } from "@/lib/redirect";
import { JoinWaitlistForm } from "./join-waitlist-form";

export const metadata: Metadata = {
  title: "Join the waiting list",
  description:
    "Real therapeutic techniques, guided through conversation with Claude — free, forever. Join the waiting list for early access.",
};

const REASONS = [
  "Evidence-based techniques — CBT, ACT, DBT and more, not generic advice",
  "Guided through real conversation with Claude, not a static worksheet",
  "Free in Claude, forever — no credit card, no trial",
  "Mood check-ins to track what's actually working",
] as const;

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
      <header className="flex flex-col gap-10 bg-accent px-6 py-12 text-accent-foreground sm:py-16">
        <Link href="/waitlist">
          <WordMark className="text-accent-foreground" />
        </Link>
        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
          <p className="text-xs font-semibold tracking-wide text-accent-foreground/70 uppercase">
            Coming soon
          </p>
          <h1 className="text-3xl font-semibold text-balance sm:text-4xl">
            Therapy techniques, guided through real conversation
          </h1>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-col gap-10 px-6 py-16">
        <ul className="flex flex-col gap-3">
          {REASONS.map((reason) => (
            <li key={reason} className="flex items-start gap-3 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-accent-foreground" aria-hidden />
              <span className="text-balance">{reason}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-4 border-t border-foreground/20 pt-8">
          <p className="text-muted-foreground text-sm">
            We&apos;re letting people in a few at a time — join the list and we&apos;ll email you
            an invite code as spots open up.
          </p>
          <JoinWaitlistForm />
          <p className="text-muted-foreground text-sm">
            Already have a code?{" "}
            <Link href={inviteHref} className="underline underline-offset-2">
              Enter it here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
