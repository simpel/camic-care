import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/redirect";
import { SignInForm } from "./sign-in-form";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session) {
    // Already signed in — honor a redirect target (e.g. followed a stale
    // sign-in link) instead of always landing on the dashboard.
    const { redirect: redirectParam } = await searchParams;
    redirect(safeRedirectPath(redirectParam) ?? "/dashboard");
  }

  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
