"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Heading } from "@repo/ui/components/heading";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";
import { authClient } from "@/lib/auth-client";
import { safeRedirectPath } from "@/lib/redirect";

type Pending = "magic-link" | "google" | "guest" | null;

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  // Guest sign-in is device-bound and unrecoverable (see the dialog copy), so
  // confirm intent before creating the throwaway anonymous user rather than
  // firing it straight from the button.
  const [guestConfirmOpen, setGuestConfirmOpen] = useState(false);

  const anyPending = pending !== null;

  // Where to send the user after a successful sign-in, in priority order:
  //   1. Mid MCP OAuth flow (e.g. claude.ai's "Connect") — the query string
  //      is the /api/auth/mcp/authorize request Better Auth bounced here
  //      with; resume it so the OAuth code gets back to the client. Gate on
  //      the real OAuth markers so stray params (utm_*, ref, …) don't shove
  //      a normal sign-in into the authorize endpoint.
  //   2. A `redirect` param — set by an authed page that bounced an
  //      unauthenticated visitor here; return them to where they were going.
  //   3. Otherwise /you, the chat-first home.
  const isOAuthFlow =
    searchParams.has("client_id") && searchParams.get("response_type") === "code";
  const callbackURL = isOAuthFlow
    ? `/api/auth/mcp/authorize?${searchParams.toString()}`
    : (safeRedirectPath(searchParams.get("redirect")) ?? "/you");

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

  async function handleGuest() {
    setGuestConfirmOpen(false);
    setPending("guest");
    let error;
    try {
      ({ error } = await authClient.signIn.anonymous());
    } catch (err) {
      setPending(null);
      console.error("[sign-in] guest fetch failed", err);
      toast.error("Couldn't reach the server. Try again.");
      return;
    }
    setPending(null);
    if (error) {
      console.error("[sign-in] guest error", error);
      toast.error(error.message ?? "Couldn't continue as guest. Try again.");
      return;
    }
    if (callbackURL.startsWith("/api/")) {
      // Resuming an MCP OAuth flow: callbackURL points at
      // /api/auth/mcp/authorize, a backend endpoint that issues its own HTTP
      // redirects. Next's client router only soft-navigates app routes and
      // no-ops here, so this needs a real browser navigation.
      window.location.href = callbackURL;
    } else {
      // Normal in-app destination (/you, redirect param): a soft SPA
      // navigation is smoother than a full page reload, and push() alone
      // already fetches the destination fresh (there's no stale cached
      // entry for a route this session hasn't visited yet).
      router.push(callbackURL);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <Heading as="h1">Sign in</Heading>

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
              <Button
                variant="ghost"
                disabled={anyPending}
                onClick={() => setGuestConfirmOpen(true)}
              >
                {pending === "guest" && <Loader2 className="animate-spin" />}
                Continue as guest
              </Button>
            </div>
          </>
        )}
      </div>

      <AlertDialog open={guestConfirmOpen} onOpenChange={setGuestConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Continue without an account?</AlertDialogTitle>
            <AlertDialogDescription>
              Guest mode lets you start right away, but it has real limits.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="text-muted-foreground space-y-3 text-sm">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                It lives on <strong>this browser only</strong>. Another device, or clearing your
                cookies, starts a brand-new empty guest — your history won&apos;t follow.
              </li>
              <li>
                It&apos;s <strong>unrecoverable</strong>. There&apos;s no email to sign back in with,
                so a lost session can&apos;t be restored.
              </li>
              <li>
                You <strong>can&apos;t upgrade to a paid plan</strong> as a guest — you&apos;ll need
                to add an email or Google first.
              </li>
            </ul>
            <p>
              You can add an email or Google later and we&apos;ll keep everything you&apos;ve done —
              best to do it from this same browser.
            </p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction onClick={handleGuest}>Continue as guest</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
