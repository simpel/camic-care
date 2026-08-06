"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Heading } from "@repo/ui/components/heading";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { Separator } from "@repo/ui/shadcn/components/ui/separator";
import { authClient } from "@/lib/auth-client";
import { safeRedirectPath } from "@/lib/redirect";

type Pending = "magic-link" | "google" | null;

export function SignInForm({
  variant = "page",
  redirectTo,
}: {
  variant?: "page" | "dialog";
  /** Overrides the `redirect` query param below — for a caller that isn't a
   * full page (e.g. a technique's gate sheet) and so has no query string of
   * its own to carry the destination. */
  redirectTo?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  const anyPending = pending !== null;

  // Where to send the user after a successful sign-in, in priority order:
  //   1. Mid MCP OAuth flow (e.g. claude.ai's "Connect") — the query string
  //      is the /api/auth/mcp/authorize request Better Auth bounced here
  //      with; resume it so the OAuth code gets back to the client. Gate on
  //      the real OAuth markers so stray params (utm_*, ref, …) don't shove
  //      a normal sign-in into the authorize endpoint.
  //   2. `redirectTo`, if the caller supplied one directly.
  //   3. A `redirect` param — set by an authed page that bounced an
  //      unauthenticated visitor here; return them to where they were going.
  //   4. Otherwise /you, the active thread.
  const isOAuthFlow =
    searchParams.has("client_id") && searchParams.get("response_type") === "code";
  const callbackURL = isOAuthFlow
    ? `/api/auth/mcp/authorize?${searchParams.toString()}`
    : (redirectTo ?? safeRedirectPath(searchParams.get("redirect")) ?? "/you");

  // Surfaces the invite-gate rejection the Google OAuth callback redirects
  // back here with (see lib/auth.ts's `user.create.before` hook and
  // handleGoogle's `errorCallbackURL` below) — strip the param after showing
  // it so a refresh doesn't re-toast.
  useEffect(() => {
    const error = searchParams.get("error");
    if (error === "NOT_INVITED") {
      toast.error("This email hasn't been invited yet.", {
        description: "Join the waiting list and we'll email you a code.",
      });
      router.replace("/waitlist");
    }
  }, [searchParams, router]);

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setPending("magic-link");
    try {
      const { error } = await authClient.signIn.magicLink({
        email,
        callbackURL,
      });
      setPending(null);
      if (error) {
        console.error("[sign-in] magic-link error", error);
        toast.error(error.message ?? "Couldn't send the link. Try again.");
        return;
      }
      setSent(true);
    } catch (err) {
      // Network-level failure (e.g. a cross-origin/CORS block) rejects rather
      // than returning { error } — catch it so it isn't an unhandled rejection.
      setPending(null);
      console.error("[sign-in] magic-link fetch failed", err);
      toast.error("Couldn't reach the server. Try again.");
    }
  }

  async function handleGoogle() {
    setPending("google");
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL,
        errorCallbackURL: "/sign-in",
      });
      if (error) {
        setPending(null);
        console.error("[sign-in] google error", error);
        toast.error(error.message ?? "Couldn't continue with Google. Try again.");
      }
    } catch (err) {
      setPending(null);
      console.error("[sign-in] google fetch failed", err);
      toast.error("Couldn't reach the server. Try again.");
    }
  }

  // The homepage composer's sign-in dialog (#118) reuses this form's fields
  // and logic wholesale rather than a bespoke modal — the dialog wrapper
  // supplies its own DialogTitle, so the page-only <main>/<Heading> chrome
  // is skipped for that variant to avoid a duplicated "Sign in" heading.
  const content = (
    <>
      {sent ? (
          <p className="text-muted-foreground text-sm">
            Check <span className="text-foreground font-medium">{email}</span> for a link to sign
            in.
          </p>
        ) : (
          <>
            <form className="flex flex-col gap-4" onSubmit={handleMagicLink}>
              <div className="flex flex-col gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="e.g. name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={anyPending}
                  required
                />
              </div>
              <Button type="submit" disabled={anyPending}>
                {pending === "magic-link" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Send />
                )}
                {pending === "magic-link" ? "Sending link…" : "Send magic link"}
              </Button>
            </form>

            <div className="relative flex items-center">
              <Separator className="flex-1" />
              <span className="text-muted-foreground px-2 text-xs">or</span>
              <Separator className="flex-1" />
            </div>

            <div className="flex flex-col gap-2">
              <Button variant="outline" disabled={anyPending} onClick={handleGoogle}>
                {pending === "google" && <Loader2 className="animate-spin" />}
                Continue with Google
              </Button>
            </div>
          </>
        )}
    </>
  );

  if (variant === "dialog") {
    return <div className="flex w-full flex-col gap-8">{content}</div>;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <Heading as="h1">Sign in</Heading>
        {content}
      </div>
    </main>
  );
}
