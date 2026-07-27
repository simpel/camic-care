"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, Ticket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { joinWaitlist, redeemCode } from "./actions";

type Pending = "code" | "email" | null;

export function WaitlistForm({
  redirectTarget,
  prefillCode,
}: {
  redirectTarget: string | null;
  prefillCode: string | null;
}) {
  const router = useRouter();
  const [code, setCode] = useState(prefillCode ?? "");
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const anyPending = pending !== null;

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    setPending("code");
    const result = await redeemCode(code, redirectTarget);
    setPending(null);
    if (result.status === "error") {
      toast.error(result.message);
      return;
    }
    router.push(result.redirectTo);
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setPending("email");
    const result = await joinWaitlist(email);
    setPending(null);
    if (result.status === "error") {
      toast.error(result.message);
      return;
    }
    setJoined(true);
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-10">
      <form className="flex flex-col gap-4" onSubmit={handleRedeem}>
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Have an invite code?</Label>
          <Input
            id="code"
            placeholder="e.g. AB12CD34"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            disabled={anyPending}
            required
          />
        </div>
        <Button type="submit" disabled={anyPending}>
          {pending === "code" ? <Loader2 className="animate-spin" /> : <Ticket />}
          {pending === "code" ? "Checking…" : "Enter"}
        </Button>
      </form>

      <div className="relative">
        <div className="border-border absolute inset-0 flex items-center border-t" />
        <div className="relative flex justify-center">
          <span className="bg-background text-muted-foreground px-2 text-xs">or</span>
        </div>
      </div>

      {joined ? (
        <p className="text-muted-foreground text-sm">
          You&apos;re on the list — we&apos;ll email you when it&apos;s your turn.
        </p>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleJoin}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Join the waiting list</Label>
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
          <Button type="submit" variant="outline" disabled={anyPending}>
            {pending === "email" ? <Loader2 className="animate-spin" /> : <Send />}
            {pending === "email" ? "Joining…" : "Join the waiting list"}
          </Button>
        </form>
      )}
    </div>
  );
}
