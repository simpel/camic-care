import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { safeRedirectPath } from "@/lib/redirect";
import { SignInForm } from "../../src/features/sign-in/sign-in-form";

export const metadata: Metadata = privatePageMetadata({ title: "Sign in" });

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session) {
    // Already signed in — honor a redirect target (e.g. followed a stale
    // sign-in link) instead of always landing on /you.
    const { redirect: redirectParam } = await searchParams;
    redirect(safeRedirectPath(redirectParam) ?? "/you");
  }

  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
