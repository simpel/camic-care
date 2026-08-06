import type { Metadata } from "next";
import Link from "next/link";
import { resolveInviteCode } from "@repo/db/queries";
import { privatePageMetadata } from "@/lib/metadata";
import { safeRedirectPath } from "@/lib/redirect";
import { Heading } from "@repo/ui/components/heading";
import { ContinueInviteButton } from "@/src/features/invite/continue-invite-button";

export const metadata: Metadata = privatePageMetadata({ title: "Your invite" });

const ERROR_COPY: Record<"invalid" | "revoked" | "expired" | "consumed", string> = {
  invalid: "This invite link isn't valid.",
  revoked: "This invite has been revoked.",
  expired: "This invite has expired.",
  consumed: "This invite has already been used.",
};

export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; code?: string }>;
}) {
  const { redirect, code } = await searchParams;
  const redirectTarget = safeRedirectPath(redirect);
  const resolved = code ? await resolveInviteCode(code) : ({ status: "invalid" } as const);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-8">
        {resolved.status === "ok" ? (
          <>
            <div className="flex flex-col gap-2">
              <Heading as="h1">You&apos;re invited</Heading>
              <p className="text-muted-foreground text-sm">
                Continue as{" "}
                <span className="text-foreground font-medium">{resolved.email}</span> and
                we&apos;ll email you a sign-in link.
              </p>
            </div>
            <ContinueInviteButton
              code={code as string}
              email={resolved.email}
              redirectTarget={redirectTarget}
            />
          </>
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
