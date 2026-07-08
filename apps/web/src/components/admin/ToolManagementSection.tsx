import { useState, useMemo, forwardRef, useImperativeHandle, useRef } from 'react'
import { actions } from 'astro:actions'
import { type ColumnDef } from '@tanstack/react-table'
import { Trash2, Plus, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { DataTable, SectionHeader } from '@/components/ui/data-table'
import { Input } from '@/components/ui/input'
import { ToolFormModal, type ToolFormData } from './ToolFormModal'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

export interface Tool {
	id: string
	name: string
	description: string
	category?: string
	enabled: number | null
	internal?: boolean
}

interface Props {
	initialTools: Tool[]
}

interface DbToolsTableHandle {
	startAdding: () => void
}

const internalColumns: ColumnDef<Tool>[] = [
	{
		accessorKey: 'name',
		header: 'Name',
		cell: ({ row }) => (
			<span className='font-medium'>{row.original.name}</span>
		),
		filterFn: 'includesString',
	},
	{
		accessorKey: 'description',
		header: 'Description',
		cell: ({ getValue }) => (
			<span className='text-sm text-muted-foreground block max-w-sm truncate'>{getValue() as string}</span>
		),
	},
]

function InternalToolsTable({ tools, globalFilter }: { tools: Tool[]; globalFilter: string }) {
	return (
		<DataTable
			columns={internalColumns}
			data={tools}
			pageSize={20}
			filterValue={globalFilter}
			emptyMessage="No internal tools found."
		/>
	)
}

const DbToolsTable = forwardRef<DbToolsTableHandle, { initialTools: Tool[]; globalFilter: string }>(
	function DbToolsTable({ initialTools, globalFilter }, ref) {
		const [tools, setTools] = useState<Tool[]>(initialTools)
		const [isModalOpen, setIsModalOpen] = useState(false)
		const [pendingDelete, setPendingDelete] = useState<string | null>(null)

		useImperativeHandle(ref, () => ({ startAdding: () => setIsModalOpen(true) }))

		const fetchTools = async () => {
			const { data, error } = await actions.tools.list()
			if (error) { console.error('Failed to fetch tools:', error); return }
			setTools(
				((data as Record<string, unknown>[]) ?? [])
					.filter((m) => m.internal !== true)
					.map((m) => ({
						id: m.id as string,
						name: m.name as string,
						description: ((m.headline ?? m.concept ?? m.description ?? '') as string),
						category: (m.schoolName as string | undefined) ?? undefined,
						enabled: m.enabled as number | null,
					}))
			)
		}

		const handleAddTool = async (data: ToolFormData) => {
			const { error } = await actions.tools.updateMeta({ id: data.id, name: data.name })
			if (error) throw new Error('Failed to create tool')
			setIsModalOpen(false)
			await fetchTools()
		}

		const handleToggleTool = async (toolId: string) => {
			const tool = tools.find((t) => t.id === toolId)
			const { error } = await actions.tools.toggle({ id: toolId, enabled: tool?.enabled === 0 })
			if (error) throw new Error('Failed to toggle tool')
			await fetchTools()
		}

		const confirmDeleteTool = async () => {
			if (!pendingDelete) return
			const { error } = await actions.tools.delete({ id: pendingDelete })
			setPendingDelete(null)
			if (error) throw new Error('Failed to delete tool')
			await fetchTools()
		}

		const columns = useMemo<ColumnDef<Tool>[]>(
			() => [
				{
					accessorKey: 'name',
					header: 'Name',
					cell: ({ row }) => (
						<a href={`/admin/tools/${row.original.id}`}>
							<span className='font-medium hover:underline'>{row.original.name}</span>
						</a>
					),
					filterFn: 'includesString',
				},
				{
					accessorKey: 'description',
					header: 'Description',
					cell: ({ getValue }) => (
						<span className='text-sm text-muted-foreground block max-w-sm truncate'>{getValue() as string}</span>
					),
				},
				{
					accessorKey: 'category',
					header: 'School',
					cell: ({ getValue }) => {
						const val = getValue() as string | undefined
						return val ? <span className='text-xs text-muted-foreground'>{val}</span> : null
					},
				},
				{
					id: 'enabled',
					header: 'Enabled',
					cell: ({ row }) => (
						<Switch
							checked={row.original.enabled === 1}
							onCheckedChange={() => handleToggleTool(row.original.id)}
						/>
					),
				},
				{
					id: 'actions',
					header: '',
					cell: ({ row }) => (
						<TooltipProvider>
							<div className='flex items-center justify-end gap-2'>
								<Tooltip>
									<TooltipTrigger>
										<a href={`/admin/tools/${row.original.id}`}>
											<Button variant='ghost' size='icon' className='size-8'>
												<Pencil className='h-3.5 w-3.5' />
											</Button>
										</a>
									</TooltipTrigger>
									<TooltipContent>Edit tool</TooltipContent>
								</Tooltip>
								<Tooltip>
									<TooltipTrigger>
										<Button
											variant='ghost'
											size='icon'
											className='size-8 text-destructive hover:text-destructive'
											onClick={() => setPendingDelete(row.original.id)}
										>
											<Trash2 className='h-3.5 w-3.5' />
										</Button>
									</TooltipTrigger>
									<TooltipContent>Delete tool</TooltipContent>
								</Tooltip>
							</div>
						</TooltipProvider>
					),
				},
			],
			[tools]
		)

		return (
			<>
				<DataTable
					columns={columns}
					data={tools}
					pageSize={20}
					filterValue={globalFilter}
					emptyMessage="No tools found."
				/>

				<ToolFormModal
					isOpen={isModalOpen}
					onClose={() => setIsModalOpen(false)}
					onSubmit={handleAddTool}
				/>

				<AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>Delete tool?</AlertDialogTitle>
							<AlertDialogDescription>
								This will permanently delete this tool. This action cannot be undone.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>Cancel</AlertDialogCancel>
							<AlertDialogAction variant='destructive' onClick={confirmDeleteTool}>Delete</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</>
		)
	}
)

export function ToolManagementSection({ initialTools }: Props) {
	const tableRef = useRef<DbToolsTableHandle>(null)
	const [globalFilter, setGlobalFilter] = useState('')

	const dbTools = initialTools.filter((t) => !t.internal)
	const internalTools = initialTools.filter((t) => t.internal)

	return (
		<div className='space-y-10'>
			<SectionHeader
				heading="Tools"
				actions={
					<Button onClick={() => tableRef.current?.startAdding()}>
						<Plus className='h-4 w-4' />
						Add Tool
					</Button>
				}
				filter={
					<Input
						placeholder="Filter tools..."
						value={globalFilter}
						onChange={(e) => setGlobalFilter(e.target.value)}
						className="w-full"
					/>
				}
			>
				<DbToolsTable ref={tableRef} initialTools={dbTools} globalFilter={globalFilter} />
			</SectionHeader>

			<SectionHeader heading="Built-in Tools">
				<p className='text-sm text-muted-foreground mb-4'>
					Code-based tools shipped with the platform. Not editable.
				</p>
				<InternalToolsTable tools={internalTools} globalFilter={globalFilter} />
			</SectionHeader>
		</div>
	)
}
