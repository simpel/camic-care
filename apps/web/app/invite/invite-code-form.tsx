"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Ticket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { redeemCode } from "./actions";

export function InviteCodeForm({
  redirectTarget,
  prefillCode,
}: {
  redirectTarget: string | null;
  prefillCode: string | null;
}) {
  const router = useRouter();
  const [code, setCode] = useState(prefillCode ?? "");
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const result = await redeemCode(code, redirectTarget);
    setPending(false);
    if (result.status === "error") {
      toast.error(result.message);
      return;
    }
    router.push(result.redirectTo);
  }

  return (
    <form className="flex w-full max-w-sm flex-col gap-4" onSubmit={handleSubmit}>
      <div className="flex flex-col gap-2">
        <Label htmlFor="code">Invite code</Label>
        <Input
          id="code"
          placeholder="e.g. AB12CD34"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={pending}
          autoFocus
          required
        />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Ticket />}
        {pending ? "Checking…" : "Enter"}
      </Button>
    </form>
  );
}
