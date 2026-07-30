import type { Metadata } from "next";
import Link from "next/link";
import { verifyProfileClaimToken } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Heading } from "@repo/ui/components/heading";
import { privatePageMetadata } from "@/lib/metadata";
import { ClaimForm } from "../../src/features/claim/claim-form";

export const metadata: Metadata = privatePageMetadata({ title: "Save your account" });

export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const valid = token ? verifyProfileClaimToken(token) : null;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-8">
        {valid && token ? (
          <>
            <div className="flex flex-col gap-2">
              <Heading as="h1">Save your account</Heading>
              <p className="text-muted-foreground text-sm">
                Add an email or Google login and everything from your guest session stays with
                you — on any device.
              </p>
            </div>
            <ClaimForm token={token} />
          </>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Heading as="h1">This link has expired</Heading>
              <p className="text-muted-foreground text-sm">
                Claim links are valid for a short time. Ask in your assistant to save your
                account again to get a fresh link.
              </p>
            </div>
            <Button variant="outline" render={<Link href="/sign-in">Go to sign in</Link>} />
          </div>
        )}
      </div>
    </main>
  );
}
