"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { sendInviteMagicLink } from "./actions";

export function ContinueInviteButton({
  code,
  email,
  redirectTarget,
}: {
  code: string;
  email: string;
  redirectTarget: string | null;
}) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleClick() {
    setPending(true);
    const result = await sendInviteMagicLink(code, redirectTarget);
    setPending(false);
    if (result.status === "error") {
      toast.error(result.message);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <p className="text-muted-foreground text-sm">
        Check <span className="text-foreground font-medium">{email}</span> for a link to sign in.
      </p>
    );
  }

  return (
    <Button onClick={handleClick} disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <Send />}
      {pending ? "Sending link…" : "Continue"}
    </Button>
  );
}
