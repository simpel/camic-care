"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { authClient } from "@/lib/auth-client";

type Pending = "magic-link" | "google" | "guest" | null;

export function SignInForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  const anyPending = pending !== null;

  // If we were sent here mid MCP OAuth flow (e.g. from claude.ai's
  // "Connect"), the query string is the /api/auth/mcp/authorize request
  // Better Auth redirected here with. After signing in we must resume that
  // request there instead of going to /dashboard, or the OAuth flow never
  // gets its authorization code back to the client. Gate on the actual
  // OAuth markers, not just any query, so stray params (utm_*, ref, …)
  // don't shove a normal sign-in into the authorize endpoint.
  const isOAuthFlow =
    searchParams.has("client_id") && searchParams.get("response_type") === "code";
  const callbackURL = isOAuthFlow
    ? `/api/auth/mcp/authorize?${searchParams.toString()}`
    : "/dashboard";

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setPending("magic-link");
    const { error } = await authClient.signIn.magicLink({
      email,
      callbackURL,
    });
    setPending(null);
    if (error) {
      toast.error(error.message ?? "Couldn't send the link. Try again.");
      return;
    }
    setSent(true);
  }

  async function handleGoogle() {
    setPending("google");
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL,
    });
    if (error) {
      setPending(null);
      toast.error(error.message ?? "Couldn't continue with Google. Try again.");
    }
  }

  async function handleGuest() {
    setPending("guest");
    const { error } = await authClient.signIn.anonymous();
    setPending(null);
    if (error) {
      toast.error(error.message ?? "Couldn't continue as guest. Try again.");
      return;
    }
    // A real browser navigation, not router.push: when resuming an MCP
    // OAuth flow, callbackURL points at /api/auth/mcp/authorize, a backend
    // endpoint that issues its own HTTP redirects — Next's client router
    // only knows how to soft-navigate to app routes and silently no-ops on
    // this URL instead.
    window.location.href = callbackURL;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <h1 className="text-2xl font-semibold">Sign in</h1>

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

            <div className="relative">
              <div className="border-border absolute inset-0 flex items-center border-t" />
              <div className="relative flex justify-center">
                <span className="bg-background text-muted-foreground px-2 text-xs">or</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button variant="outline" disabled={anyPending} onClick={handleGoogle}>
                {pending === "google" && <Loader2 className="animate-spin" />}
                Continue with Google
              </Button>
              <Button variant="ghost" disabled={anyPending} onClick={handleGuest}>
                {pending === "guest" && <Loader2 className="animate-spin" />}
                Continue as guest
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
