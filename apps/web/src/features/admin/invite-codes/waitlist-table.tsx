"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, MessageSquarePlus, Send } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
  RowSelectionState,
} from "@tanstack/react-table";
import type { listWaitlistEntries } from "@repo/db/queries";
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
import { Checkbox } from "@repo/ui/shadcn/components/ui/checkbox";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/shadcn/components/ui/popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";

type WaitlistEntry = Awaited<ReturnType<typeof listWaitlistEntries>>[number];

async function sendInvite(id: string, note?: string): Promise<{ code: string }> {
  const response = await fetch(`/api/admin/waitlist/${id}/invite`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note }),
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to send invite");
  }
  return response.json();
}

export function WaitlistTable({ initialEntries }: { initialEntries: WaitlistEntry[] }) {
  const [entries] = useState<WaitlistEntry[]>(initialEntries);
  // Codes sent during this page visit — entry.inviteCode won't reflect them
  // until the page reloads, so track them separately rather than fabricating
  // a fake relation object.
  const [sentCodes, setSentCodes] = useState<Record<string, string>>({});
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [bulkSending, setBulkSending] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [bulkNote, setBulkNote] = useState("");

  const isInvited = useCallback(
    (entry: WaitlistEntry) => Boolean(entry.invitedAt) || Boolean(sentCodes[entry.id]),
    [sentCodes],
  );

  async function handleSendOne(id: string, email: string) {
    setPendingIds((prev) => new Set(prev).add(id));
    try {
      const { code } = await sendInvite(id, notes[id]);
      setSentCodes((prev) => ({ ...prev, [id]: code }));
      toast.success(`Invite sent to ${email}`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to send invite.");
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function handleSendSelected(ids: string[]) {
    setBulkSending(true);
    setPendingIds((prev) => new Set([...prev, ...ids]));

    const results = await Promise.allSettled(
      ids.map(async (id) => {
        const entry = entries.find((e) => e.id === id);
        const { code } = await sendInvite(id, notes[id] ?? bulkNote);
        return { id, email: entry?.email ?? id, code };
      }),
    );

    const succeeded: string[] = [];
    const failed: string[] = [];
    for (const result of results) {
      if (result.status === "fulfilled") {
        setSentCodes((prev) => ({ ...prev, [result.value.id]: result.value.code }));
        succeeded.push(result.value.email);
      } else {
        failed.push(result.reason instanceof Error ? result.reason.message : "Unknown error");
      }
    }

    setPendingIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    setRowSelection({});
    setBulkSending(false);
    setBulkNote("");

    if (succeeded.length > 0) {
      toast.success(
        succeeded.length === 1 ? `Invite sent to ${succeeded[0]}` : `Sent ${succeeded.length} invites`,
      );
    }
    if (failed.length > 0) {
      setErrorMessage(
        `${failed.length} invite${failed.length === 1 ? "" : "s"} failed to send: ${failed.join("; ")}`,
      );
    }
  }

  const columns = useMemo<ColumnDef<WaitlistEntry>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={table.getIsAllRowsSelected()}
            indeterminate={table.getIsSomeRowsSelected() && !table.getIsAllRowsSelected()}
            onCheckedChange={(checked) => table.toggleAllRowsSelected(checked)}
            aria-label="Select all"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            disabled={!row.getCanSelect()}
            onCheckedChange={(checked) => row.toggleSelected(checked)}
            aria-label="Select row"
          />
        ),
        enableSorting: false,
      },
      {
        accessorKey: "email",
        header: "Email",
        cell: ({ row }) => <div className="font-medium">{row.original.email}</div>,
      },
      {
        accessorKey: "createdAt",
        header: "Joined",
        cell: ({ row }) => (
          <div className="text-muted-foreground">{row.original.createdAt.toLocaleDateString()}</div>
        ),
      },
      {
        id: "invited",
        header: "Invited",
        cell: ({ row }) => {
          const entry = row.original;
          const code = sentCodes[entry.id] ?? entry.inviteCode?.code;
          return isInvited(entry) ? (
            <Badge variant="outline">{code ? `Sent · ${code}` : "Sent"}</Badge>
          ) : (
            "—"
          );
        },
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => {
          const entry = row.original;
          const invited = isInvited(entry);
          const pending = pendingIds.has(entry.id);
          const hasNote = Boolean(notes[entry.id]?.trim());
          return (
            <div className="flex items-center justify-end gap-1">
              {!invited && (
                <Popover>
                  <PopoverTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        aria-label="Add a personal note"
                      >
                        <MessageSquarePlus className={hasNote ? "text-accent" : undefined} />
                      </Button>
                    }
                  />
                  <PopoverContent align="end" className="w-72">
                    <Textarea
                      placeholder="Optional personal note…"
                      value={notes[entry.id] ?? ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [entry.id]: e.target.value }))
                      }
                      rows={3}
                    />
                  </PopoverContent>
                </Popover>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={invited || pending}
                onClick={() => handleSendOne(entry.id, entry.email)}
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send invite
              </Button>
            </div>
          );
        },
      },
    ],
    [sentCodes, pendingIds, isInvited, notes],
  );

  const table = useReactTable({
    data: entries,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    enableRowSelection: (row) => !isInvited(row.original),
    onRowSelectionChange: setRowSelection,
    state: { rowSelection },
  });

  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Heading size="h4">Waiting list</Heading>
        <p className="text-muted-foreground text-sm">
          Sending an invite mints a single-use code and emails it to the person. Select several to
          send them all at once.
        </p>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-4">
            <span className="text-muted-foreground text-sm">{selectedIds.length} selected</span>
            <Button size="sm" disabled={bulkSending} onClick={() => handleSendSelected(selectedIds)}>
              {bulkSending ? <Loader2 className="animate-spin" /> : <Send />}
              {bulkSending
                ? "Sending…"
                : `Send ${selectedIds.length} invite${selectedIds.length === 1 ? "" : "s"}`}
            </Button>
          </div>
          <Textarea
            placeholder="Optional personal note for all selected (rows with their own note keep it instead)…"
            value={bulkNote}
            onChange={(e) => setBulkNote(e.target.value)}
            disabled={bulkSending}
            rows={2}
            className="max-w-md"
          />
        </div>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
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

      <AlertDialog
        open={errorMessage !== null}
        onOpenChange={(open) => {
          if (!open) setErrorMessage(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Something went wrong</AlertDialogTitle>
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
