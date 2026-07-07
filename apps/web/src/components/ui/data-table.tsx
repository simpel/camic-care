import { useState, useEffect, useMemo } from 'react'
import {
	useReactTable,
	getCoreRowModel,
	getFilteredRowModel,
	getPaginationRowModel,
	getSortedRowModel,
	flexRender,
	type ColumnDef,
	type SortingState,
	type RowSelectionState,
} from '@tanstack/react-table'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { buttonVariants } from '@/components/ui/button';
import { Button } from '@/components/ui/button'
import { type VariantProps } from 'class-variance-authority'
import { Checkbox } from '@/components/ui/checkbox'
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/table'

export interface SectionHeaderProps {
	heading: string
	description?: React.ReactNode
	actions?: React.ReactNode
	filter?: React.ReactNode
	children?: React.ReactNode
	className?: string
	id?: string
	navLabel?: string
}

export function SectionHeader({ heading, description, actions, filter, children, className, id, navLabel }: SectionHeaderProps) {
	return (
		<div id={id} data-nav-label={navLabel ?? undefined} className={cn("space-y-4 mb-10", className)}>
			<div className="space-y-1">
				<div className="flex flex-wrap items-center gap-4 lg:flex-nowrap">
					<h1 className="text-3xl font-heading flex-shrink-0 order-1">{heading}</h1>
					{actions && (
						<div className="order-2 ml-auto flex items-center gap-2 flex-shrink-0 lg:order-3">{actions}</div>
					)}
					{filter && (
						<div className="w-full order-3 lg:w-auto lg:order-2 lg:max-w-xs lg:mr-auto">{filter}</div>
					)}
				</div>
				{description && (
					<p className="text-sm text-muted-foreground">{description}</p>
				)}
			</div>
			{children}
		</div>
	)
}

export type SelectionScope = { type: 'page'; ids: string[] } | { type: 'all' }

export interface BatchAction<TData> {
	label: string
	icon?: React.ReactNode
	variant?: VariantProps<typeof buttonVariants>['variant']
	onAction: (selection: SelectionScope, rows: TData[]) => void
}

export interface DataTableProps<TData> {
	columns: ColumnDef<TData>[]
	data: TData[]
	totalRows?: number
	pageSize?: number
	filterValue?: string
	onFilterChange?: (v: string) => void
	emptyMessage?: string
	onRowClick?: (row: TData) => void
	batchActions?: BatchAction<TData>[]
	getRowId?: (row: TData) => string
}

export function DataTable<TData>({
	columns: callerColumns,
	data,
	totalRows,
	pageSize = 10,
	filterValue,
	onFilterChange,
	emptyMessage = 'No results',
	onRowClick,
	batchActions,
	getRowId,
}: DataTableProps<TData>) {
	const [sorting, setSorting] = useState<SortingState>([])
	const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
	const [selectionScope, setSelectionScope] = useState<'page' | 'all'>('page')

	const columns = useMemo<ColumnDef<TData>[]>(() => {
		if (!batchActions) return callerColumns

		const checkboxCol: ColumnDef<TData> = {
			id: '__select__',
			header: ({ table }) => (
				<Checkbox
					checked={table.getIsAllPageRowsSelected()}
					indeterminate={table.getIsSomePageRowsSelected()}
					onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
				/>
			),
			cell: ({ row }) => (
				<Checkbox
					checked={row.getIsSelected()}
					onCheckedChange={(v) => row.toggleSelected(!!v)}
					onClick={(e) => e.stopPropagation()}
				/>
			),
			enableSorting: false,
			size: 40,
		}

		return [checkboxCol, ...callerColumns]
	}, [callerColumns, batchActions])

	const table = useReactTable({
		data,
		columns,
		state: {
			sorting,
			globalFilter: filterValue,
			rowSelection,
		},
		getRowId: getRowId as ((row: TData, index: number) => string) | undefined,
		onSortingChange: setSorting,
		onGlobalFilterChange: onFilterChange,
		onRowSelectionChange: setRowSelection,
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getFilteredRowModel: getFilteredRowModel(),
		getPaginationRowModel: getPaginationRowModel(),
		initialState: { pagination: { pageSize } },
	})

	useEffect(() => {
		setRowSelection({})
		setSelectionScope('page')
	}, [filterValue, sorting, table.getState().pagination.pageIndex])

	const selectedPageRows = table.getSelectedRowModel().rows
	const selectedCount = selectionScope === 'all' ? (totalRows ?? data.length) : selectedPageRows.length
	const hasSelection = selectedCount > 0
	const allPageSelected = table.getIsAllPageRowsSelected()
	const showSelectAllBanner = allPageSelected && totalRows !== undefined && selectionScope === 'page' && totalRows > data.length

	const buildScope = (): SelectionScope => {
		if (selectionScope === 'all') return { type: 'all' }
		return { type: 'page', ids: selectedPageRows.map((r) => r.id) }
	}

	return (
		<div className="space-y-4">
			{batchActions && hasSelection && (
				<div className="flex items-center gap-3 px-4 py-2 bg-muted rounded-lg border">
					<span className="text-sm font-medium">
						{selectedCount} row{selectedCount !== 1 ? 's' : ''} selected
					</span>
					<div className="flex items-center gap-2 ml-auto">
						{batchActions.map((action, i) => (
							<Button
								key={i}
								variant={action.variant ?? 'outline'}
								size="sm"
								onClick={() => action.onAction(buildScope(), selectedPageRows.map((r) => r.original))}
							>
								{action.icon}
								{action.label}
							</Button>
						))}
						<Button
							variant="ghost"
							size="sm"
							onClick={() => { setRowSelection({}); setSelectionScope('page') }}
						>
							Clear
						</Button>
					</div>
				</div>
			)}

			{showSelectAllBanner && (
				<div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
					<span>
						{table.getRowModel().rows.length} rows on this page selected.
					</span>
					<button
						className="underline font-medium hover:no-underline"
						onClick={() => setSelectionScope('all')}
					>
						Select all {totalRows} rows
					</button>
					<span className="text-blue-400">·</span>
					<button
						className="underline hover:no-underline"
						onClick={() => { setRowSelection({}); setSelectionScope('page') }}
					>
						Clear selection
					</button>
				</div>
			)}

			<div className="overflow-x-auto rounded-lg border border-border bg-background">
				<Table>
					<TableHeader>
						{table.getHeaderGroups().map((headerGroup) => (
							<TableRow key={headerGroup.id}>
								{headerGroup.headers.map((header) => (
									<TableHead
										key={header.id}
										onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
										className={[
											header.column.getCanSort() ? 'cursor-pointer select-none' : '',
											header.column.id === 'actions' ? 'sticky right-0 bg-background z-10 w-px whitespace-nowrap' : '',
										].filter(Boolean).join(' ')}
										style={header.column.id === '__select__' ? { width: 40 } : undefined}
									>
										{header.isPlaceholder ? null : (
											<div className="flex items-center gap-1">
												{flexRender(header.column.columnDef.header, header.getContext())}
												{header.column.getIsSorted() === 'asc'
													? ' ↑'
													: header.column.getIsSorted() === 'desc'
														? ' ↓'
														: null}
											</div>
										)}
									</TableHead>
								))}
							</TableRow>
						))}
					</TableHeader>
					<TableBody>
						{table.getRowModel().rows.length === 0 ? (
							<TableRow>
								<TableCell
									colSpan={columns.length}
									className="text-center text-muted-foreground py-8"
								>
									{emptyMessage}
								</TableCell>
							</TableRow>
						) : (
							table.getRowModel().rows.map((row) => (
								<TableRow
									key={row.id}
									onClick={onRowClick ? () => onRowClick(row.original) : undefined}
									className={onRowClick ? 'cursor-pointer' : undefined}
									data-state={row.getIsSelected() ? 'selected' : undefined}
								>
									{row.getVisibleCells().map((cell) => (
										<TableCell
											key={cell.id}
											className={cell.column.id === 'actions' ? 'sticky right-0 bg-background z-10 w-px whitespace-nowrap' : ''}
										>
											{flexRender(cell.column.columnDef.cell, cell.getContext())}
										</TableCell>
									))}
								</TableRow>
							))
						)}
					</TableBody>
				</Table>
			</div>

			<div className="flex items-center justify-between">
				<span className="text-sm text-muted-foreground">
					Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
				</span>
				<div className="flex items-center gap-2">
					<Button
						variant="outline"
						size="icon"
						className="size-8"
						onClick={() => table.previousPage()}
						disabled={!table.getCanPreviousPage()}
					>
						<ChevronLeft className="h-4 w-4" />
					</Button>
					<Button
						variant="outline"
						size="icon"
						className="size-8"
						onClick={() => table.nextPage()}
						disabled={!table.getCanNextPage()}
					>
						<ChevronRight className="h-4 w-4" />
					</Button>
				</div>
			</div>
		</div>
	)
}
