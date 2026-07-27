"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { joinWaitlist } from "./actions";

export function JoinWaitlistForm() {
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const result = await joinWaitlist(email);
    setPending(false);
    if (result.status === "error") {
      toast.error(result.message);
      return;
    }
    setJoined(true);
  }

  if (joined) {
    return (
      <p className="text-accent-foreground/80 text-sm">
        You&apos;re on the list — we&apos;ll email you when it&apos;s your turn.
      </p>
    );
  }

  return (
    <form className="flex flex-col gap-3 sm:flex-row" onSubmit={handleSubmit}>
      <Input
        type="email"
        placeholder="your_email@domain.com"
        aria-label="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={pending}
        required
        className="bg-background text-foreground sm:max-w-xs"
      />
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Send />}
        {pending ? "Joining…" : "Join the waiting list"}
      </Button>
    </form>
  );
}
