import type { Metadata } from "next";
import { safeRedirectPath } from "@/lib/redirect";
import { WaitlistForm } from "./waitlist-form";

export const metadata: Metadata = {
  title: "Join the waiting list",
};

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; code?: string }>;
}) {
  const { redirect, code } = await searchParams;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">Therapy is launching soon</h1>
          <p className="text-muted-foreground text-sm">
            We&apos;re letting people in a few at a time. Enter an invite code if you have one, or
            join the waiting list and we&apos;ll email you when it&apos;s your turn.
          </p>
        </div>
        <WaitlistForm redirectTarget={safeRedirectPath(redirect)} prefillCode={code ?? null} />
      </div>
    </main>
  );
}
