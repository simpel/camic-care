import { useState, useMemo } from 'react'
import { type ColumnDef } from '@tanstack/react-table'
import { DataTable, SectionHeader } from '@/components/ui/data-table'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Trash2 } from 'lucide-react'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'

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
						<TooltipProvider>
							<Tooltip>
								<TooltipTrigger>
									<Button
										variant='ghost'
										size='icon'
										onClick={(e) => {
											e.stopPropagation()
											handleDelete(row.original.id)
										}}
									>
										<Trash2 className='size-4 text-muted-foreground' />
									</Button>
								</TooltipTrigger>
								<TooltipContent>Delete entry</TooltipContent>
							</Tooltip>
						</TooltipProvider>
					</div>
				),
			},
		],
		[]
	)

	return (
		<>
			<SectionHeader heading="History" description="All your past tool invocations.">
				<DataTable
					columns={columns}
					data={data}
					onRowClick={(row) => setSelectedRow(row)}
					emptyMessage="No history yet"
				/>
			</SectionHeader>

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
