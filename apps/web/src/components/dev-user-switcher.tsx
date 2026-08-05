"use client";

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, User, FlaskConical, Hourglass, Copy, LogOut, Zap } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/shadcn/components/ui/popover";
import { Button } from "@repo/ui/shadcn/components/ui/button";

interface DevUser {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  tierName?: string;
}

export function DevUserSwitcher() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [waitlistPending, startWaitlistTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [devUsers, setDevUsers] = useState<DevUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [waitlistCode, setWaitlistCode] = useState<string | null>(null);
  const [credits, setCredits] = useState<{ current: number; max: number } | null>(null);

  useEffect(() => {
    // Fetch available dev users from the database
    fetch("/api/dev/users")
      .then((res) => res.json())
      .then((data) => {
        setDevUsers(data.users || []);
      })
      .catch(() => {
        // Fallback if endpoint not available yet
        setDevUsers([
          { id: "dev-seed-user", name: "Dev User", email: "dev-user@local.test", isAdmin: false },
          { id: "dev-seed-admin", name: "Dev Admin", email: "dev-admin@local.test", isAdmin: true },
        ]);
      })
      .finally(() => setLoading(false));

    // Fetch current credits
    fetch("/api/dev/current-credits")
      .then((res) => res.json())
      .then((data) => {
        setCredits({ current: data.credits, max: data.maxCredits });
      })
      .catch(() => setCredits(null));
  }, [open]);

  function switchTo(userId: string) {
    startTransition(async () => {
      const res = await fetch("/api/dev/switch-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: userId }),
      });
      if (res.ok) {
        setOpen(false);
        router.push("/you");
      }
    });
  }

  function logout() {
    startTransition(async () => {
      await authClient.signOut();
      setOpen(false);
      router.push("/sign-in");
    });
  }

  function fetchWaitlistCode() {
    startWaitlistTransition(async () => {
      const res = await fetch("/api/dev/waitlist-code", { method: "POST" });
      if (res.ok) {
        const { code } = (await res.json()) as { code: string; email: string };
        setWaitlistCode(code);
      }
    });
  }

  function copyWaitlistCode() {
    if (!waitlistCode) return;
    navigator.clipboard.writeText(waitlistCode);
    toast.success("Invite code copied");
  }

  // Group users by type
  const normalUsers = devUsers.filter((u) => !u.isAdmin && !u.tierName);
  const tierUsers = devUsers.filter((u) => u.tierName);
  const adminUsers = devUsers.filter((u) => u.isAdmin);

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              variant="secondary"
              size={credits ? "sm" : "icon"}
              aria-label="Switch dev user"
            >
              <FlaskConical />
              {credits && (
                <span className="font-mono tabular-nums">
                  {credits.current.toFixed(1)}
                </span>
              )}
            </Button>
          }
        />
        <PopoverContent align="end" side="top" className="w-64">
          {/* Credits display */}
          {credits && credits.max > 0 && (
            <div className="mb-3 p-2 bg-muted rounded">
              <div className="flex justify-between items-baseline mb-1.5">
                <p className="text-xs font-medium text-muted-foreground">Credits</p>
                <p className="text-xs font-mono font-semibold">
                  {credits.current.toFixed(1)}
                </p>
              </div>
              <div className="w-full bg-secondary rounded-full h-2">
                <div
                  className="bg-gradient-to-r from-blue-500 to-cyan-500 h-2 rounded-full transition-all"
                  style={{
                    width: `${Math.min((credits.current / credits.max) * 100, 100)}%`,
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                of {credits.max.toFixed(1)}
              </p>
            </div>
          )}

          <p className="px-1 pb-2 text-xs font-medium text-muted-foreground">
            Switch dev user
          </p>

          {loading ? (
            <p className="px-1 py-2 text-xs text-muted-foreground">Loading users…</p>
          ) : (
            <>
              {/* Normal users */}
              {normalUsers.length > 0 && (
                <>
                  {normalUsers.map((user) => (
                    <Button
                      key={user.id}
                      variant="ghost"
                      className="justify-start w-full"
                      disabled={pending}
                      onClick={() => switchTo(user.id)}
                    >
                      <User className="w-4 h-4" />
                      {user.name}
                    </Button>
                  ))}
                </>
              )}

              {/* Tier users */}
              {tierUsers.length > 0 && (
                <>
                  <p className="px-1 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                    Paid tiers
                  </p>
                  {tierUsers.map((user) => (
                    <Button
                      key={user.id}
                      variant="ghost"
                      className="justify-start w-full"
                      disabled={pending}
                      onClick={() => switchTo(user.id)}
                    >
                      <Zap className="w-4 h-4" />
                      {user.name}
                    </Button>
                  ))}
                </>
              )}

              {/* Admin users */}
              {adminUsers.length > 0 && (
                <>
                  {normalUsers.length === 0 && tierUsers.length === 0 && (
                    <p className="px-1 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                      Admin
                    </p>
                  )}
                  {adminUsers.map((user) => (
                    <Button
                      key={user.id}
                      variant="ghost"
                      className="justify-start w-full"
                      disabled={pending}
                      onClick={() => switchTo(user.id)}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {user.name}
                    </Button>
                  ))}
                </>
              )}

              <Button
                variant="ghost"
                className="justify-start w-full"
                disabled={pending}
                onClick={logout}
              >
                <LogOut className="w-4 h-4" />
                Logged out
              </Button>
            </>
          )}

          <p className="px-1 pt-3 pb-1 text-xs font-medium text-muted-foreground">
            Waitlist invite code
          </p>
          {waitlistCode ? (
            <Button
              variant="ghost"
              className="w-full justify-start font-mono text-xs"
              onClick={copyWaitlistCode}
            >
              <Copy className="w-4 h-4" />
              {waitlistCode}
            </Button>
          ) : (
            <Button
              variant="ghost"
              className="justify-start w-full"
              disabled={waitlistPending}
              onClick={fetchWaitlistCode}
            >
              <Hourglass className="w-4 h-4" />
              Get invite code
            </Button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
