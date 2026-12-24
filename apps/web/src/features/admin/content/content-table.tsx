"use client";

import Link from "next/link";
import { type ColumnDef, tableFeatures, useTable } from "@tanstack/react-table";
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

// No optional features: these tables only render rows.
const features = tableFeatures({});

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
  const columns: ColumnDef<typeof features, ContentRow>[] = [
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

  const table = useTable({ features, data: rows, columns });

  return (
    <div className="rounded-md border">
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
    </div>
  );
}
