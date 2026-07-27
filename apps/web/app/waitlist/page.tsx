import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { WordMark } from "@repo/ui/components/word-mark";
import { safeRedirectPath } from "@/lib/redirect";
import {
  FREE_FEATURES,
  PAID_FEATURES,
  PAID_PLAN_NAME,
  PAID_PLAN_PRICE_USD,
  type PricingFeature,
} from "@/lib/pricing";
import { JoinWaitlistForm } from "./join-waitlist-form";

export const metadata: Metadata = {
  title: "Join the waiting list",
  description:
    "Real therapeutic techniques, guided through conversation with Claude — free, forever. Join the waiting list for early access.",
};

const WHY_IT_WORKS = [
  {
    title: "Evidence-based",
    description:
      "Drawn from CBT, ACT, DBT and beyond, each technique is grounded in an established therapeutic approach.",
  },
  {
    title: "Guided, not generic",
    description:
      "Each technique adapts to what you're bringing — Claude walks you through it in a real conversation, not a static worksheet.",
  },
  {
    title: "Free in Claude, forever",
    description:
      "The full technique library and mood check-ins cost nothing, permanently — paste one link into Claude and start. No credit card, no trial to run out.",
  },
] as const;

const FEATURE_LIMIT = 4;

/**
 * Plain checkmark list of the top `FEATURE_LIMIT` features — deliberately
 * not `../feature-list.tsx`'s `FeatureList`, which turns some rows into
 * links to /learn articles. /learn isn't in proxy.ts's gate bypass list, so
 * those links would just bounce a pre-launch visitor straight back here.
 */
function PlainFeatureList({ features }: { features: PricingFeature[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {features.slice(0, FEATURE_LIMIT).map((feature) => (
        <li key={feature.label} className="flex items-start gap-3 text-sm">
          <Check className="mt-0.5 size-4 shrink-0 text-accent-foreground" aria-hidden />
          <span className="text-balance">{feature.label}</span>
        </li>
      ))}
    </ul>
  );
}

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
      <header className="flex flex-col gap-10 bg-accent px-6 py-12 text-accent-foreground sm:py-20">
        <Link href="/waitlist">
          <WordMark className="text-accent-foreground" />
        </Link>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          <p className="text-xs font-semibold tracking-wide text-accent-foreground/70 uppercase">
            Coming soon
          </p>
          <h1 className="text-4xl font-semibold text-balance sm:text-5xl">
            Therapy techniques, guided through real conversation
          </h1>
          <p className="max-w-xl text-lg text-balance text-accent-foreground/80">
            Evidence-based methods from CBT, ACT, DBT and beyond — talked through with Claude,
            free, forever.
          </p>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-16 px-6 py-16">
        <section className="grid grid-cols-1 gap-8 sm:grid-cols-3">
          {WHY_IT_WORKS.map((item) => (
            <div key={item.title} className="flex flex-col gap-2">
              <h2 className="text-base font-semibold">{item.title}</h2>
              <p className="text-muted-foreground text-sm text-balance">{item.description}</p>
            </div>
          ))}
        </section>

        <section className="flex flex-col gap-8 border-t border-foreground/20 pt-16 sm:grid sm:grid-cols-2 sm:gap-12">
          <div className="flex flex-col gap-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Free — in Claude only
            </h2>
            <p className="text-muted-foreground text-sm">
              Basic access, forever. No credit card required.
            </p>
            <PlainFeatureList features={FREE_FEATURES} />
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {PAID_PLAN_NAME} — ${PAID_PLAN_PRICE_USD}/month
            </h2>
            <p className="text-muted-foreground text-sm">In Claude and on the web.</p>
            <PlainFeatureList features={PAID_FEATURES} />
          </div>
        </section>

        <section className="flex flex-col gap-6 border-t border-foreground/20 pt-16">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold">We&apos;re letting people in a few at a time</h2>
            <p className="text-muted-foreground text-sm">
              Join the list and we&apos;ll email you an invite code as spots open up.
            </p>
          </div>
          <JoinWaitlistForm />
          <p className="text-muted-foreground text-sm">
            Already have a code?{" "}
            <Link href={inviteHref} className="underline underline-offset-2">
              Enter it here
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
