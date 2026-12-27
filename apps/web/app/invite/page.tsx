import type { Metadata } from "next";
import Link from "next/link";
import { resolveInviteCode } from "@repo/db/queries";
import { privatePageMetadata } from "@/lib/metadata";
import { safeRedirectPath } from "@/lib/redirect";
import { Heading } from "@repo/ui/components/heading";
import { auth } from "@/lib/auth";

export const metadata: Metadata = privatePageMetadata({ title: "Your invite" });

const ERROR_COPY: Record<"invalid" | "revoked" | "expired" | "consumed", string> = {
  invalid: "This invite link isn't valid.",
  revoked: "This invite has been revoked.",
  expired: "This invite has expired — sign in normally and we'll check for a newer one.",
  consumed: "This invite has already been used — just sign in normally instead.",
};

/**
 * Fallback for old-format `/invite?code=...` links already sent before the
 * invite email started embedding a magic-link verify URL directly (see
 * app/api/admin/waitlist/[id]/invite/route.tsx) — new invites never link
 * here. Auto-fires the real sign-in link server-side on load instead of
 * requiring a "Continue" click, so an old link still ends up as exactly one
 * email/one click, matching the new flow.
 */
export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; code?: string }>;
}) {
  const { redirect, code } = await searchParams;
  const redirectTarget = safeRedirectPath(redirect);
  const resolved = code ? await resolveInviteCode(code) : ({ status: "invalid" } as const);

  if (resolved.status === "ok") {
    await auth.api.signInMagicLink({
      body: { email: resolved.email, callbackURL: redirectTarget ?? "/you" },
      headers: new Headers(),
    });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-8">
        {resolved.status === "ok" ? (
          <div className="flex flex-col gap-2">
            <Heading as="h1">You&apos;re invited</Heading>
            <p className="text-muted-foreground text-sm">
              Check{" "}
              <span className="text-foreground font-medium">{resolved.email}</span> for a link
              to sign in.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <Heading as="h1">Invite not available</Heading>
              <p className="text-muted-foreground text-sm">{ERROR_COPY[resolved.status]}</p>
            </div>
            <Link href="/waitlist" className="text-sm underline underline-offset-2">
              Join the waiting list
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
