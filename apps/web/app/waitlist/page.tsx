import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@repo/db";
import { WordMark } from "@repo/ui/components/word-mark";
import { publicPageMetadata } from "@/lib/metadata";
import { safeRedirectPath } from "@/lib/redirect";
import { JoinWaitlistForm } from "./join-waitlist-form";

export const metadata: Metadata = publicPageMetadata({
  title: "Join the waiting list",
  description:
    "Real therapeutic techniques, guided through conversation with Claude — free, forever. Join the waiting list for early access.",
  path: "/waitlist",
});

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

  const techniques = await prisma.technique.findMany({
    select: { name: true, description: true, slug: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col">
      <div className="bg-accent text-accent-foreground">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16 sm:px-12 sm:py-24">
          <Link href="/waitlist">
            <WordMark className="text-accent-foreground">Therapy</WordMark>
          </Link>

          <div className="flex w-full max-w-xl flex-col gap-4">
            <h1 className="text-3xl font-semibold text-balance">
              Therapy techniques, guided through real conversation
            </h1>
            <p className="text-accent-foreground/80 text-base text-balance">
              Evidence-based methods from CBT, ACT, DBT and beyond — free to use in Claude,
              forever.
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
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-6 py-14 sm:px-12">
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-3">
          {WAITLIST_FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="relative border-2 border-border bg-secondary p-5 pt-7 shadow-sm"
            >
              <h2 className="absolute top-0 left-4 -translate-y-1/2 border-2 border-foreground/20 bg-secondary px-3 py-1.5 text-xs font-semibold shadow-sm">
                {feature.title}
              </h2>
              <p className="text-muted-foreground text-base text-balance">{feature.description}</p>
            </div>
          ))}
        </div>

        {techniques.length > 0 && (
          <div className="flex flex-col gap-6 border-t border-foreground/20 pt-8">
            <h2 className="text-lg font-semibold">Available techniques</h2>
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {techniques.map((technique) => (
                <Link
                  key={technique.name}
                  href={`/techniques/${technique.slug}`}
                  className="group flex flex-col gap-1.5 hover:opacity-75 transition-opacity"
                >
                  <h3 className="text-base font-semibold">{technique.name}</h3>
                  <p className="text-muted-foreground text-sm text-balance">
                    {technique.description}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const WAITLIST_FEATURES = [
  {
    title: "Proven techniques",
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
