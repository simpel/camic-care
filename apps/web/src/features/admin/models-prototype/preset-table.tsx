"use client";

// PROTOTYPE — real @tanstack/react-table, mirroring
// apps/web/src/features/admin/content/content-table.tsx's shape. Row
// actions use the same dropdown-menu pattern as
// apps/web/src/features/admin/users/users-table.tsx (Menu icon trigger,
// ghost/sm button).

import { useState } from "react";
import { Menu, Star } from "lucide-react";
import { toast } from "sonner";
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/shadcn/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { PresetDialog } from "./preset-dialog";
import { modelLabel, type MockPreset } from "./mock-data";

function RowActions({
  preset,
  onSave,
  onSetDefault,
}: {
  preset: MockPreset;
  onSave: (p: MockPreset) => void;
  onSetDefault: (id: string) => void;
}) {
  const [editOpen, setEditOpen] = useState(false);

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="sm" aria-label={`Actions for ${preset.name}`}>
              <Menu className="size-4" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setEditOpen(true)}>Edit</DropdownMenuItem>
          <DropdownMenuItem disabled={preset.isDefault} onClick={() => onSetDefault(preset.id)}>
            Set as default
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <PresetDialog preset={preset} onSave={onSave} open={editOpen} onOpenChange={setEditOpen} />
    </div>
  );
}

export function PresetTable({
  presets,
  onSave,
}: {
  presets: MockPreset[];
  onSave: (p: MockPreset) => void;
}) {
  function setDefault(id: string) {
    const preset = presets.find((p) => p.id === id);
    if (!preset) return;
    onSave({ ...preset, isDefault: true });
    toast.success(`${preset.name} is now default`);
  }

  const columns: ColumnDef<MockPreset>[] = [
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
      accessorKey: "gatewayModelId",
      header: "Model",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">{modelLabel(row.original.gatewayModelId)}</span>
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
      cell: ({ row }) => <RowActions preset={row.original} onSave={onSave} onSetDefault={setDefault} />,
    },
  ];

  const table = useReactTable({ data: presets, columns, getCoreRowModel: getCoreRowModel() });

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <TableHead key={header.id}>
                {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
