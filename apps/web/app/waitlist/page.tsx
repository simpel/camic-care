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
    <main className="flex min-h-screen flex-col justify-center gap-12 bg-accent px-6 py-16 text-accent-foreground sm:px-16">
      <Link href="/waitlist">
        <WordMark className="text-accent-foreground">Therapy</WordMark>
      </Link>

      <div className="flex w-full max-w-xl flex-col gap-6">
        <h1 className="text-4xl font-semibold text-balance sm:text-5xl">
          Therapy techniques, guided through real conversation
        </h1>
        <p className="text-accent-foreground/80 text-lg text-balance">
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
    </main>
  );
}
