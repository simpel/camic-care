"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
  SortingState,
  getSortedRowModel,
  ColumnFiltersState,
  getFilteredRowModel,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { cn } from "@repo/ui/shadcn/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@repo/ui/shadcn/components/ui/dropdown-menu";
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
import { Loader2, Menu } from "lucide-react";

const ROLES = ["user", "admin"] as const;
type Role = (typeof ROLES)[number];

const ROLE_LABELS: Record<Role, string> = {
  user: "User",
  admin: "Admin",
};

interface User {
  id: string;
  name: string | null;
  email: string;
  role: string;
  banned?: boolean | null;
  banReason?: string | null;
  createdAt: Date;
  _count: { techniqueUsages: number };
  /** True only for an admin comp subscription (verified against Stripe's
   * discounts, not derived from "has any active subscription" — see
   * apps/web/app/admin/users/page.tsx). Drives both the "Free Paid Access"
   * badge and whether the revoke action is offered. */
  freePaidTier: boolean;
  /** True for any active/trialing/past_due subscription, comp or real. */
  isPaid: boolean;
  /** Alias of `freePaidTier`, kept alongside it for readability at call
   * sites that care specifically about "is this a comp". */
  isComp: boolean;
  /** This month's AI usage cost for this user's profile, pre-formatted
   * (e.g. "$4.35") — formatted server-side so this client component doesn't
   * need to value-import @repo/ai (which would pull Prisma into the bundle). */
  costLabel: string;
  /** True when a paid user's AI cost this month exceeds the flat plan price
   * — a net loss on this subscriber. */
  losingMoney: boolean;
  /** Derived from InviteCode state for this email (see
   * apps/web/app/admin/users/page.tsx's `listInviteStatusByEmail`) — account
   * creation no longer rejects an uninvited sign-in attempt, so
   * "never-invited" is how an admin sees someone who signed in without ever
   * being invited. */
  inviteStatus: "never-invited" | "invited-pending" | "consumed" | "revoked" | "expired";
}

async function toggleFreePaidTier(userId: string, grant: boolean) {
  const method = grant ? "POST" : "DELETE";
  const response = await fetch(`/api/admin/users/${userId}/free-paid-tier`, {
    method,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to update free paid tier");
  }

  return response.json();
}

async function updateRole(userId: string, role: Role) {
  const response = await fetch(`/api/admin/users/${userId}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to update role");
  }

  return response.json();
}

async function toggleUserSuspension(
  userId: string,
  banned: boolean,
  banReason?: string | null,
) {
  const response = await fetch(`/api/admin/users/${userId}/suspend`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ banned, banReason }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to update user suspension");
  }

  return response.json();
}

async function deleteUserAccount(userId: string) {
  const response = await fetch(`/api/admin/users/${userId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to delete user");
  }

  return response.json();
}

async function grantCredits(userId: string, credits: number, note: string) {
  const response = await fetch(`/api/admin/users/${userId}/credits`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credits, note: note || undefined }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to grant credits");
  }

  return response.json();
}

export function UsersTable({
  initialUsers,
  currentUserId,
}: {
  initialUsers: User[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>(initialUsers);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [suspendTargetUser, setSuspendTargetUser] = useState<User | null>(null);
  const [suspendReasonInput, setSuspendReasonInput] = useState<string>("");
  const [deleteTargetUser, setDeleteTargetUser] = useState<User | null>(null);
  const [creditsTargetUser, setCreditsTargetUser] = useState<User | null>(null);
  const [creditsAmountInput, setCreditsAmountInput] = useState<string>("");
  const [creditsNoteInput, setCreditsNoteInput] = useState<string>("");

  const columns: ColumnDef<User>[] = [
    {
      accessorKey: "name",
      header: "Name",
      cell: ({ row }) => (
        <div className="font-medium">{row.original.name || "—"}</div>
      ),
    },
    {
      accessorKey: "email",
      header: "Email",
      cell: ({ row }) => (
        <div className="text-muted-foreground">{row.original.email}</div>
      ),
    },
    {
      accessorKey: "role",
      header: "Role / Status",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          {row.original.role === "admin" && (
            <Badge variant="secondary">Admin</Badge>
          )}
          {row.original.banned && (
            <Badge
              variant="destructive"
              title={row.original.banReason || "Account suspended"}
            >
              Suspended
            </Badge>
          )}
          {row.original.inviteStatus === "never-invited" && (
            <Badge variant="outline" title="Signed in without ever being invited">
              Never invited
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "freePaidTier",
      header: "Free Paid Access",
      cell: ({ row }) => (
        <div>
          {row.original.freePaidTier && (
            <Badge variant="outline">Granted</Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "Joined",
      cell: ({ row }) => (
        <div className="text-muted-foreground">
          {row.original.createdAt.toLocaleDateString()}
        </div>
      ),
    },
    {
      accessorKey: "costLabel",
      header: "Cost this month",
      cell: ({ row }) => (
        <div
          className={cn(
            "text-right tabular-nums",
            row.original.losingMoney && "text-destructive",
          )}
        >
          {row.original.costLabel}
        </div>
      ),
    },
    {
      accessorKey: "_count.techniqueUsages",
      header: "Sessions",
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {row.original._count.techniqueUsages}
        </div>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={loadingUserId === row.original.id}
                >
                  {loadingUserId === row.original.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Menu className="h-4 w-4" />
                  )}
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => router.push(`/admin/users/${row.original.id}`)}
              >
                View usage
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={loadingUserId === row.original.id}
                onClick={() => {
                  setCreditsTargetUser(row.original);
                  setCreditsAmountInput("");
                  setCreditsNoteInput("");
                }}
              >
                Grant credits…
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {!row.original.isPaid && (
                <DropdownMenuItem
                  onClick={() =>
                    handleToggleFreePaidTier(
                      row.original.id,
                      row.original.email,
                      false,
                    )
                  }
                  disabled={loadingUserId === row.original.id}
                >
                  Grant free paid access
                </DropdownMenuItem>
              )}
              {row.original.isComp && (
                <DropdownMenuItem
                  onClick={() =>
                    handleToggleFreePaidTier(
                      row.original.id,
                      row.original.email,
                      true,
                    )
                  }
                  disabled={loadingUserId === row.original.id}
                >
                  Revoke free paid access
                </DropdownMenuItem>
              )}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger
                  disabled={loadingUserId === row.original.id}
                >
                  Change role
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup
                    value={row.original.role}
                    onValueChange={(value) =>
                      handleChangeRole(
                        row.original.id,
                        row.original.email,
                        value as Role,
                      )
                    }
                  >
                    {ROLES.map((role) => (
                      <DropdownMenuRadioItem
                        key={role}
                        value={role}
                        closeOnClick
                        disabled={
                          row.original.id === currentUserId && role !== "admin"
                        }
                      >
                        {ROLE_LABELS[role]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={
                  row.original.id === currentUserId ||
                  loadingUserId === row.original.id
                }
                onClick={() => {
                  setSuspendTargetUser(row.original);
                  setSuspendReasonInput(row.original.banReason || "");
                }}
              >
                {row.original.banned ? "Unsuspend user" : "Suspend user"}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                disabled={
                  row.original.id === currentUserId ||
                  loadingUserId === row.original.id
                }
                onClick={() => setDeleteTargetUser(row.original)}
              >
                Delete user
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled
                className="text-xs text-muted-foreground cursor-default"
              >
                {row.original.email}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const table = useReactTable({
    data: users,
    columns,
    getCoreRowModel: getCoreRowModel(),
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    onColumnFiltersChange: setColumnFilters,
    getFilteredRowModel: getFilteredRowModel(),
    state: {
      sorting,
      columnFilters,
    },
  });

  const runUserAction = async <T,>({
    userId,
    pendingMessage,
    successMessage,
    action,
    onSuccess,
  }: {
    userId: string;
    pendingMessage: string;
    successMessage: string;
    action: () => Promise<T>;
    onSuccess: (result: T) => void;
  }) => {
    setLoadingUserId(userId);
    toast.loading(pendingMessage, { id: userId });
    try {
      const result = await action();
      onSuccess(result);
      toast.success(successMessage, { id: userId });
    } catch (error) {
      toast.dismiss(userId);
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to update user.",
      );
    } finally {
      setLoadingUserId(null);
    }
  };

  const handleToggleFreePaidTier = (
    userId: string,
    email: string,
    currentState: boolean,
  ) =>
    runUserAction({
      userId,
      pendingMessage: currentState
        ? `Revoking free paid access for ${email}…`
        : `Granting free paid access for ${email}…`,
      successMessage: currentState
        ? `Free paid access revoked for ${email}`
        : `Free paid access granted for ${email}`,
      action: () => toggleFreePaidTier(userId, !currentState),
      onSuccess: () =>
        setUsers((prevUsers) =>
          prevUsers.map((user) =>
            user.id === userId
              ? { ...user, freePaidTier: !currentState }
              : user,
          ),
        ),
    });

  const handleChangeRole = (userId: string, email: string, role: Role) =>
    runUserAction({
      userId,
      pendingMessage: `Updating role to ${ROLE_LABELS[role]} for ${email}…`,
      successMessage: `Role updated to ${ROLE_LABELS[role]} for ${email}`,
      action: () => updateRole(userId, role),
      onSuccess: () =>
        setUsers((prevUsers) =>
          prevUsers.map((user) =>
            user.id === userId ? { ...user, role } : user,
          ),
        ),
    });

  const handleToggleSuspension = (
    userId: string,
    email: string,
    banned: boolean,
    banReason?: string | null,
  ) =>
    runUserAction({
      userId,
      pendingMessage: banned
        ? `Suspending ${email}…`
        : `Unsuspending ${email}…`,
      successMessage: banned
        ? `${email} has been suspended`
        : `${email} has been unsuspended`,
      action: () => toggleUserSuspension(userId, banned, banReason),
      onSuccess: () => {
        setUsers((prevUsers) =>
          prevUsers.map((user) =>
            user.id === userId
              ? { ...user, banned, banReason: banned ? banReason ?? null : null }
              : user,
          ),
        );
        setSuspendTargetUser(null);
        setSuspendReasonInput("");
      },
    });

  const handleDeleteUser = (userId: string, email: string) =>
    runUserAction({
      userId,
      pendingMessage: `Deleting ${email}…`,
      successMessage: `User ${email} deleted`,
      action: () => deleteUserAccount(userId),
      onSuccess: () => {
        setUsers((prevUsers) => prevUsers.filter((user) => user.id !== userId));
        setDeleteTargetUser(null);
      },
    });

  const handleGrantCredits = (userId: string, email: string, credits: number, note: string) =>
    runUserAction({
      userId,
      pendingMessage: `Granting ${credits} credits to ${email}…`,
      successMessage: `Granted ${credits} credits to ${email}`,
      action: () => grantCredits(userId, credits, note),
      onSuccess: () => {
        setCreditsTargetUser(null);
        setCreditsAmountInput("");
        setCreditsNoteInput("");
      },
    });

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {/* Suspend Confirmation Dialog */}
      <AlertDialog
        open={suspendTargetUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSuspendTargetUser(null);
            setSuspendReasonInput("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {suspendTargetUser?.banned
                ? "Unsuspend user account?"
                : "Suspend user account?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {suspendTargetUser?.banned
                ? `Unsuspending ${suspendTargetUser.email} will restore their access to the application.`
                : `Suspending ${suspendTargetUser?.email} will immediately revoke active sign-in sessions and block access.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!suspendTargetUser?.banned && (
            <div className="py-2 flex flex-col gap-2">
              <Label htmlFor="suspend-reason" className="text-sm font-medium">
                Reason (optional)
              </Label>
              <Input
                id="suspend-reason"
                placeholder="e.g. Terms violation, requested hold"
                value={suspendReasonInput}
                onChange={(e) => setSuspendReasonInput(e.target.value)}
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loadingUserId !== null}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant={suspendTargetUser?.banned ? "default" : "destructive"}
              disabled={loadingUserId !== null}
              onClick={() => {
                if (suspendTargetUser) {
                  handleToggleSuspension(
                    suspendTargetUser.id,
                    suspendTargetUser.email,
                    !suspendTargetUser.banned,
                    suspendReasonInput.trim() || null,
                  );
                }
              }}
            >
              {loadingUserId === suspendTargetUser?.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : suspendTargetUser?.banned ? (
                "Unsuspend user"
              ) : (
                "Suspend user"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Grant Credits Dialog */}
      <AlertDialog
        open={creditsTargetUser !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreditsTargetUser(null);
            setCreditsAmountInput("");
            setCreditsNoteInput("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Grant credits to {creditsTargetUser?.email}?</AlertDialogTitle>
            <AlertDialogDescription>
              Adds credits to this user&apos;s balance immediately. Use a negative number to
              correct an over-grant.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2 flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="credits-amount" className="text-sm font-medium">
                Credits
              </Label>
              <Input
                id="credits-amount"
                type="number"
                placeholder="e.g. 50"
                value={creditsAmountInput}
                onChange={(e) => setCreditsAmountInput(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="credits-note" className="text-sm font-medium">
                Note (optional)
              </Label>
              <Input
                id="credits-note"
                placeholder="e.g. goodwill credit, support ticket #123"
                value={creditsNoteInput}
                onChange={(e) => setCreditsNoteInput(e.target.value)}
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loadingUserId !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={
                loadingUserId !== null ||
                creditsAmountInput.trim() === "" ||
                !Number.isInteger(Number(creditsAmountInput))
              }
              onClick={() => {
                if (creditsTargetUser) {
                  handleGrantCredits(
                    creditsTargetUser.id,
                    creditsTargetUser.email,
                    Number(creditsAmountInput),
                    creditsNoteInput.trim(),
                  );
                }
              }}
            >
              {loadingUserId === creditsTargetUser?.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Grant credits"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={deleteTargetUser !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetUser(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete user account?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {deleteTargetUser?.email}? This action cannot be undone and will permanently delete the user account, profile, and all associated data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loadingUserId !== null}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={loadingUserId !== null}
              onClick={() => {
                if (deleteTargetUser) {
                  handleDeleteUser(deleteTargetUser.id, deleteTargetUser.email);
                }
              }}
            >
              {loadingUserId === deleteTargetUser?.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Delete user"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Error Alert Dialog */}
      <AlertDialog
        open={errorMessage !== null}
        onOpenChange={(open) => {
          if (!open) setErrorMessage(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Couldn&apos;t update user</AlertDialogTitle>
            <AlertDialogDescription>{errorMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
