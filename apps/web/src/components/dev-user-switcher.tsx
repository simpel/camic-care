"use client";

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, User, FlaskConical, Hourglass, Copy, LogOut, Zap, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import {
  getDevUsersAction,
  getCurrentCreditsAction,
  switchDevUserAction,
  getWaitlistCodeAction,
  getMainThreadTranscriptAction,
} from "./dev-actions";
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
  const [copyingConversation, setCopyingConversation] = useState(false);

  useEffect(() => {
    // Fetch available dev users from the database
    getDevUsersAction()
      .then((users) => {
        if (users.length > 0) {
          setDevUsers(users);
        } else {
          setDevUsers([
            { id: "dev-seed-user", name: "Dev User", email: "dev-user@local.test", isAdmin: false },
            { id: "dev-seed-admin", name: "Dev Admin", email: "dev-admin@local.test", isAdmin: true },
          ]);
        }
      })
      .catch(() => {
        setDevUsers([
          { id: "dev-seed-user", name: "Dev User", email: "dev-user@local.test", isAdmin: false },
          { id: "dev-seed-admin", name: "Dev Admin", email: "dev-admin@local.test", isAdmin: true },
        ]);
      })
      .finally(() => setLoading(false));

    // Fetch current credits
    getCurrentCreditsAction()
      .then((data) => {
        setCredits(data);
      })
      .catch(() => setCredits(null));
  }, [open]);

  function switchTo(userId: string) {
    startTransition(async () => {
      try {
        const res = await switchDevUserAction(userId);
        if (res.success && res.token) {
          setOpen(false);
          window.location.href = `/api/auth/magic-link/verify?token=${res.token}&callbackURL=/you`;
        } else {
          toast.error(res.error || "Failed to switch user");
        }
      } catch (err) {
        console.error("[DevUserSwitcher] exception caught:", err);
        toast.error("An unexpected error occurred while switching user");
      }
    });
  }

  function logout() {
    startTransition(async () => {
      await authClient.signOut();
      setOpen(false);
      window.location.href = "/sign-in";
    });
  }

  function fetchWaitlistCode() {
    startWaitlistTransition(async () => {
      const data = await getWaitlistCodeAction();
      if (data?.code) {
        setWaitlistCode(data.code);
      } else {
        toast.error("Failed to fetch invite code");
      }
    });
  }

  function copyWaitlistCode() {
    if (!waitlistCode) return;
    navigator.clipboard.writeText(waitlistCode);
    toast.success("Invite code copied");
  }

  async function copyMainThreadConversation() {
    setCopyingConversation(true);
    try {
      const res = await getMainThreadTranscriptAction();
      if (!res.success) {
        toast.error(res.error || "Failed to fetch conversation");
        return;
      }
      if (!res.transcript) {
        toast.info("No main thread conversation found");
        return;
      }
      await navigator.clipboard.writeText(res.transcript);
      toast.success("Main thread conversation copied");
    } catch {
      toast.error("Failed to copy conversation");
    } finally {
      setCopyingConversation(false);
    }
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
            Main thread conversation
          </p>
          <Button
            variant="ghost"
            className="justify-start w-full"
            disabled={copyingConversation}
            onClick={copyMainThreadConversation}
          >
            <MessageSquare className="w-4 h-4" />
            Copy conversation
          </Button>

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
