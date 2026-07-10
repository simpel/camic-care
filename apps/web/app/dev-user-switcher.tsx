"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, User, UserRoundX, FlaskConical } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/shadcn/components/ui/popover";
import { Button } from "@repo/ui/shadcn/components/ui/button";

const DEV_USERS = [
  { key: "normal", label: "Normal user", icon: User },
  { key: "admin", label: "Admin", icon: ShieldCheck },
  { key: "anon", label: "Anonymous", icon: UserRoundX },
] as const;

export function DevUserSwitcher() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  function switchTo(user: (typeof DEV_USERS)[number]["key"]) {
    startTransition(async () => {
      const res = await fetch("/api/dev/switch-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user }),
      });
      if (res.ok) {
        setOpen(false);
        router.push("/dashboard");
        router.refresh();
      }
    });
  }

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button variant="secondary" size="icon" aria-label="Switch dev user">
              <FlaskConical />
            </Button>
          }
        />
        <PopoverContent align="end" side="top" className="w-56">
          <p className="px-1 pb-1 text-xs font-medium text-muted-foreground">
            Switch dev user
          </p>
          {DEV_USERS.map(({ key, label, icon: Icon }) => (
            <Button
              key={key}
              variant="ghost"
              className="justify-start"
              disabled={pending}
              onClick={() => switchTo(key)}
            >
              <Icon />
              {label}
            </Button>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  );
}
