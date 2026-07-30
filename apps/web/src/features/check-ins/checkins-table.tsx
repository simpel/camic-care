"use client";

import { useState } from "react";
import Link from "next/link";
import {
	type Column,
	type ColumnDef,
	flexRender,
	getCoreRowModel,
	getSortedRowModel,
	type SortingState,
	useReactTable,
} from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { MAX_MOOD_RATING, formatTagLabel } from "@repo/db/constants";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/shadcn/components/ui/table";

export type CheckinRow = {
	id: string;
	rating: number;
	note: string | null;
	tags: string[];
	createdAt: string;
};

function formatDateTime(value: string) {
	return new Date(value).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

function SortableHeader({ label, column }: { label: string; column: Column<CheckinRow, unknown> }) {
	return (
		<Button
			variant="ghost"
			size="sm"
			className="-ml-3 h-8"
			onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
		>
			{label}
			<ArrowUpDown className="size-3.5" />
		</Button>
	);
}

const columns: ColumnDef<CheckinRow>[] = [
	{
		accessorKey: "createdAt",
		header: ({ column }) => <SortableHeader label="Date" column={column} />,
		cell: ({ row }) => (
			<Link href={`/you/check-in/${row.original.id}`} className="font-medium hover:underline">
				{formatDateTime(row.original.createdAt)}
			</Link>
		),
	},
	{
		accessorKey: "rating",
		header: ({ column }) => <SortableHeader label="Score" column={column} />,
		cell: ({ row }) => (
			<span className="tabular-nums">
				{row.original.rating}/{MAX_MOOD_RATING}
			</span>
		),
	},
	{
		accessorKey: "tags",
		header: "Tags",
		cell: ({ row }) =>
			row.original.tags.length > 0 ? (
				<div className="flex flex-wrap gap-1">
					{row.original.tags.map((tag) => (
						<Badge key={tag} variant="outline">
							{formatTagLabel(tag)}
						</Badge>
					))}
				</div>
			) : (
				<span className="text-muted-foreground">—</span>
			),
	},
	{
		accessorKey: "note",
		header: "Note",
		cell: ({ row }) => (
			<span className="line-clamp-1 max-w-xs text-muted-foreground text-balance">
				{row.original.note || "—"}
			</span>
		),
	},
];

/** Sortable table of a user's own check-in history — the table half of
 * /check-ins, with the historical chart above it. Data is fetched once,
 * server-side, and handed down whole (see MAX_CHECKINS_LIST_LIMIT); there's
 * no server pagination to wire up, only client-side sort. */
export function CheckinsTable({ data }: { data: CheckinRow[] }) {
	const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);

	const table = useReactTable({
		data,
		columns,
		getCoreRowModel: getCoreRowModel(),
		onSortingChange: setSorting,
		getSortedRowModel: getSortedRowModel(),
		state: { sorting },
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
										: flexRender(header.column.columnDef.header, header.getContext())}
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
