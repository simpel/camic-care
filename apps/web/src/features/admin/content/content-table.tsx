"use client";

import Link from "next/link";
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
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
import type { HeroImageRow } from "@/src/features/admin/hero-images/hero-image-thumbnail";
import { ContentImageCell } from "./content-image-cell";

export type ContentType = "article" | "technique";

export type ContentRow = {
  id: string;
  type: ContentType;
  title: string;
  subtitle: string;
  editHref: string;
  previewHref: string;
  image: HeroImageRow | null;
};

const TYPE_LABELS: Record<ContentType, string> = {
  article: "Article",
  technique: "Technique",
};

export function ContentTable({ rows }: { rows: ContentRow[] }) {
  const columns: ColumnDef<ContentRow>[] = [
    {
      accessorKey: "title",
      header: "Title",
      cell: ({ row }) => (
        <Link href={row.original.editHref} className="font-medium hover:underline">
          {row.original.title}
        </Link>
      ),
    },
    {
      accessorKey: "type",
      header: "Type",
      cell: ({ row }) => <Badge variant="secondary">{TYPE_LABELS[row.original.type]}</Badge>,
    },
    {
      accessorKey: "subtitle",
      header: "Category",
      cell: ({ row }) => <div className="text-muted-foreground">{row.original.subtitle}</div>,
    },
    {
      id: "image",
      header: "Image",
      cell: ({ row }) => <ContentImageCell title={row.original.title} image={row.original.image} />,
    },
    {
      id: "preview",
      header: "",
      cell: ({ row }) => (
        <Link
          href={row.original.previewHref}
          className="text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          Preview
        </Link>
      ),
    },
  ];

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="rounded-md border">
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
    </div>
  );
}
