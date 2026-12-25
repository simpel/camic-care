"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Menu, Star } from "lucide-react";
import { toast } from "sonner";
import { type ColumnDef, tableFeatures, useTable } from "@tanstack/react-table";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { PresetDialog } from "./preset-dialog";
import type { LanguageModelOption, PresetRow } from "./types";

// No optional features: these tables only render rows.
const features = tableFeatures({});

const DEFAULT_TOAST = "preset-default";
const DELETE_TOAST = "preset-delete";

function RowActions({
  preset,
  languageModels,
  pending,
  setPending,
}: {
  preset: PresetRow;
  languageModels: LanguageModelOption[];
  pending: string | null;
  setPending: (id: string | null) => void;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const isPending = pending === preset.id;
  const canDelete = !preset.isDefault && preset.assignmentCount === 0;

  async function setAsDefault() {
    setPending(preset.id);
    toast.loading(`Setting "${preset.name}" as default…`, { id: DEFAULT_TOAST });
    try {
      const response = await fetch(`/api/admin/models/presets/${preset.id}/default`, { method: "POST" });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Failed to set default preset");
      }
      toast.success(`"${preset.name}" is now default`, { id: DEFAULT_TOAST });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to set default preset", {
        id: DEFAULT_TOAST,
      });
    } finally {
      setPending(null);
    }
  }

  async function deletePreset() {
    setPending(preset.id);
    toast.loading(`Deleting "${preset.name}"…`, { id: DELETE_TOAST });
    try {
      const response = await fetch(`/api/admin/models/presets/${preset.id}`, { method: "DELETE" });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Failed to delete preset");
      }
      toast.success(`Deleted "${preset.name}"`, { id: DELETE_TOAST });
      setDeleteOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete preset", {
        id: DELETE_TOAST,
      });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="sm" disabled={isPending} aria-label={`Actions for ${preset.name}`}>
              <Menu className="size-4" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={isPending} onClick={() => setEditOpen(true)}>
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem disabled={preset.isDefault || isPending} onClick={setAsDefault}>
            Set as default
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            disabled={!canDelete || isPending}
            onClick={() => setDeleteOpen(true)}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PresetDialog preset={preset} languageModels={languageModels} open={editOpen} onOpenChange={setEditOpen} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete preset &ldquo;{preset.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. Only presets with no feature assignments can be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={isPending} onClick={deletePreset}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function PresetTable({
  presets,
  languageModels,
}: {
  presets: PresetRow[];
  languageModels: LanguageModelOption[];
}) {
  const [pending, setPending] = useState<string | null>(null);

  const columns: ColumnDef<typeof features, PresetRow>[] = [
    {
      accessorKey: "name",
      header: "Name",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="font-medium">{row.original.name}</span>
          {row.original.isDefault && (
            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Star className="size-3" />
              Default
            </span>
          )}
        </div>
      ),
    },
    {
      accessorKey: "modelLabel",
      header: "Model",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">{row.original.modelLabel}</span>
          {row.original.stale && (
            <Badge variant="destructive" title="This model hasn't shown up in the last catalog sync">
              Stale
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "marginPercent",
      header: () => <div className="text-right">Margin</div>,
      cell: ({ row }) => <div className="text-right tabular-nums">{row.original.marginPercent}%</div>,
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <RowActions preset={row.original} languageModels={languageModels} pending={pending} setPending={setPending} />
      ),
    },
  ];

  const table = useTable({ features, data: presets, columns });

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <TableHead key={header.id}>
                {header.isPlaceholder ? null : <table.FlexRender header={header} />}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id}><table.FlexRender cell={cell} /></TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
