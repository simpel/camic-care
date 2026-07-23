"use client";

import { useState } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/shadcn/components/ui/dropdown-menu";
import { Loader2, MoreHorizontal } from "lucide-react";

interface User {
  id: string;
  name: string | null;
  email: string;
  role: string;
  createdAt: Date;
  _count: { techniqueUsages: number };
  freePaidTier: boolean;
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

export function UsersTable({ initialUsers }: { initialUsers: User[] }) {
  const [users, setUsers] = useState<User[]>(initialUsers);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);

  const handleToggleFreePaidTierClick = async (
    e: React.MouseEvent,
    userId: string,
    currentState: boolean,
  ) => {
    e.stopPropagation();
    await handleToggleFreePaidTier(userId, currentState);
  };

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
      header: "Role",
      cell: ({ row }) => (
        <div>
          {row.original.role === "admin" && (
            <Badge variant="secondary">Admin</Badge>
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
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                disabled={loadingUserId === row.original.id}
              >
                {loadingUserId === row.original.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <MoreHorizontal className="h-4 w-4" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={(e) =>
                  handleToggleFreePaidTierClick(
                    e as unknown as React.MouseEvent,
                    row.original.id,
                    row.original.freePaidTier,
                  )
                }
                disabled={loadingUserId === row.original.id}
              >
                {row.original.freePaidTier
                  ? "Revoke free paid access"
                  : "Grant free paid access"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled className="text-xs text-muted-foreground cursor-default">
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

  const handleToggleFreePaidTier = async (
    userId: string,
    currentState: boolean,
  ) => {
    setLoadingUserId(userId);
    try {
      await toggleFreePaidTier(userId, !currentState);
      setUsers((prevUsers) =>
        prevUsers.map((user) =>
          user.id === userId
            ? { ...user, freePaidTier: !currentState }
            : user,
        ),
      );
    } catch (error) {
      console.error("Failed to toggle free paid tier:", error);
      alert(
        error instanceof Error ? error.message : "Failed to update user",
      );
    } finally {
      setLoadingUserId(null);
    }
  };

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
    </div>
  );
}
