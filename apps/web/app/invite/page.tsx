import type { Metadata } from "next";
import Link from "next/link";
import { privatePageMetadata } from "@/lib/metadata";
import { safeRedirectPath } from "@/lib/redirect";
import { InviteCodeForm } from "./invite-code-form";

export const metadata: Metadata = privatePageMetadata({ title: "Enter your invite code" });

export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; code?: string }>;
}) {
  const { redirect, code } = await searchParams;
  const redirectTarget = safeRedirectPath(redirect);
  const waitlistHref = redirectTarget
    ? `/waitlist?redirect=${encodeURIComponent(redirectTarget)}`
    : "/waitlist";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-2">
        <h1 className="text-2xl font-semibold">Enter your invite code</h1>
        <p className="text-muted-foreground text-sm">
          Paste the code from your email and you&apos;re in.
        </p>
      </div>

      <InviteCodeForm redirectTarget={redirectTarget} prefillCode={code ?? null} />

      <p className="text-muted-foreground text-sm">
        Don&apos;t have a code?{" "}
        <Link href={waitlistHref} className="underline underline-offset-2">
          Join the waiting list
        </Link>
      </p>
    </main>
  );
}
