"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { authClient } from "@/lib/auth-client";

type Pending = "magic-link" | "google" | null;

/**
 * Sign-in surface for the MCP-first "claim your guest account" flow. Both
 * providers hand off to the finalize route (carrying the claim token), which
 * attaches the just-authenticated login to the guest's profile.
 */
export function ClaimForm({ token }: { token: string }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  const callbackURL = `/api/account/claim/finalize?token=${encodeURIComponent(token)}`;
  const anyPending = pending !== null;

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setPending("magic-link");
    try {
      const { error } = await authClient.signIn.magicLink({ email, callbackURL });
      setPending(null);
      if (error) {
        toast.error(error.message ?? "Couldn't send the link. Try again.");
        return;
      }
      setSent(true);
    } catch {
      setPending(null);
      toast.error("Couldn't reach the server. Try again.");
    }
  }

  async function handleGoogle() {
    setPending("google");
    try {
      const { error } = await authClient.signIn.social({ provider: "google", callbackURL });
      if (error) {
        setPending(null);
        toast.error(error.message ?? "Couldn't continue with Google. Try again.");
      }
    } catch {
      setPending(null);
      toast.error("Couldn't reach the server. Try again.");
    }
  }

  if (sent) {
    return (
      <p className="text-muted-foreground text-sm">
        Check <span className="text-foreground font-medium">{email}</span> for a link to finish
        saving your account.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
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
          {pending === "magic-link" ? <Loader2 className="animate-spin" /> : <Send />}
          {pending === "magic-link" ? "Sending link…" : "Send magic link"}
        </Button>
      </form>

      <div className="relative">
        <div className="border-border absolute inset-0 flex items-center border-t" />
        <div className="relative flex justify-center">
          <span className="bg-background text-muted-foreground px-2 text-xs">or</span>
        </div>
      </div>

      <Button variant="outline" disabled={anyPending} onClick={handleGoogle}>
        {pending === "google" && <Loader2 className="animate-spin" />}
        Continue with Google
      </Button>
    </div>
  );
}
