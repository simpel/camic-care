import { useState, useMemo } from 'react'
import {
	useReactTable,
	getCoreRowModel,
	getPaginationRowModel,
	getSortedRowModel,
	flexRender,
	type ColumnDef,
	type SortingState,
} from '@tanstack/react-table'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Trash2 } from 'lucide-react'

export interface HistoryEntry {
	id: string
	toolId: string
	toolName: string
	invokedAt: string
	sessionId?: string
	status?: 'success' | 'error'
}

interface Props {
	initialHistory: HistoryEntry[]
}

export function HistoryTable({ initialHistory }: Props) {
	const [data, setData] = useState<HistoryEntry[]>(initialHistory)
	const [sorting, setSorting] = useState<SortingState>([])
	const [selectedRow, setSelectedRow] = useState<HistoryEntry | null>(null)

	const handleDelete = (id: string) => {
		setData((prev) => prev.filter((e) => e.id !== id))
		fetch(`/api/me/history/${id}`, { method: 'DELETE', credentials: 'include' }).catch(() => {})
	}

	const columns = useMemo<ColumnDef<HistoryEntry>[]>(
		() => [
			{
				accessorKey: 'toolName',
				header: 'Tool',
				cell: (info) => <span className='font-medium'>{info.getValue() as string}</span>,
			},
			{
				accessorKey: 'invokedAt',
				header: 'Invoked At',
				cell: (info) => {
					const d = new Date(info.getValue() as string)
					return (
						<span className='tabular-nums text-sm text-muted-foreground'>
							{d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
							{' · '}
							{d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
						</span>
					)
				},
			},
			{
				accessorKey: 'status',
				header: 'Status',
				cell: (info) => {
					const status = info.getValue() as string | undefined
					if (!status) return null
					return (
						<span
							className={`text-xs font-medium px-2 py-0.5 rounded-full ${
								status === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
							}`}
						>
							{status}
						</span>
					)
				},
			},
			{
				id: 'actions',
				header: '',
				enableSorting: false,
				cell: ({ row }) => (
					<div className='flex justify-end'>
						<Button
							variant='ghost'
							size='icon'
							aria-label='Delete entry'
							onClick={(e) => {
								e.stopPropagation()
								handleDelete(row.original.id)
							}}
						>
							<Trash2 className='size-4 text-muted-foreground' />
						</Button>
					</div>
				),
			},
		],
		[]
	)

	const table = useReactTable({
		data,
		columns,
		state: { sorting },
		onSortingChange: setSorting,
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getPaginationRowModel: getPaginationRowModel(),
	})

	return (
		<>
			<Card>
				<CardHeader>
					<CardTitle>History</CardTitle>
				</CardHeader>
				<CardContent>
					<div className='overflow-x-auto'>
						<Table>
							<TableHeader>
								{table.getHeaderGroups().map((headerGroup) => (
									<TableRow key={headerGroup.id}>
										{headerGroup.headers.map((header) => (
											<TableHead
												key={header.id}
												onClick={header.column.getToggleSortingHandler()}
												className={header.column.getCanSort() ? 'cursor-pointer select-none' : ''}
											>
												{header.isPlaceholder ? null : (
													<div className='flex items-center gap-1'>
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
										<TableCell colSpan={columns.length} className='text-center text-muted-foreground py-8'>
											No history yet
										</TableCell>
									</TableRow>
								) : (
									table.getRowModel().rows.map((row) => (
										<TableRow
											key={row.id}
											className='cursor-pointer'
											onClick={() => setSelectedRow(row.original)}
										>
											{row.getVisibleCells().map((cell) => (
												<TableCell key={cell.id}>
													{flexRender(cell.column.columnDef.cell, cell.getContext())}
												</TableCell>
											))}
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>

					<div className='flex items-center justify-between mt-4'>
						<div className='text-sm text-muted-foreground'>
							Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}
						</div>
						<div className='flex gap-2'>
							<Button
								variant='outline'
								size='sm'
								onClick={() => table.previousPage()}
								disabled={!table.getCanPreviousPage()}
							>
								Previous
							</Button>
							<Button
								variant='outline'
								size='sm'
								onClick={() => table.nextPage()}
								disabled={!table.getCanNextPage()}
							>
								Next
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>

			<Sheet open={selectedRow !== null} onOpenChange={(open) => { if (!open) setSelectedRow(null) }}>
				<SheetContent>
					<SheetHeader>
						<SheetTitle>{selectedRow?.toolName}</SheetTitle>
					</SheetHeader>
					{selectedRow && (
						<div className='mt-6 space-y-4 px-4'>
							<div>
								<p className='text-sm font-medium text-muted-foreground'>Tool</p>
								<p className='text-sm mt-1'>{selectedRow.toolName}</p>
							</div>
							<div>
								<p className='text-sm font-medium text-muted-foreground'>Invoked At</p>
								<p className='text-sm mt-1'>
									{new Date(selectedRow.invokedAt).toLocaleString('en-US', {
										month: 'long',
										day: 'numeric',
										year: 'numeric',
										hour: '2-digit',
										minute: '2-digit',
									})}
								</p>
							</div>
							{selectedRow.sessionId && (
								<div>
									<p className='text-sm font-medium text-muted-foreground'>Session ID</p>
									<p className='text-sm font-mono mt-1 break-all'>{selectedRow.sessionId}</p>
								</div>
							)}
							{selectedRow.status && (
								<div>
									<p className='text-sm font-medium text-muted-foreground'>Status</p>
									<p className='text-sm mt-1 capitalize'>{selectedRow.status}</p>
								</div>
							)}
						</div>
					)}
				</SheetContent>
			</Sheet>
		</>
	)
}
