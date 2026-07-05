import { useEffect, useMemo, useRef, useState } from 'react'
import { actions } from 'astro:actions'
import { toast } from 'sonner'
import { Plus, Trash2, Badge } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { DataTable, SectionHeader } from '@/components/ui/data-table'
import { InPageNav } from '@/components/ui/in-page-nav'
import type { ColumnDef } from '@tanstack/react-table'
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/modal'
import { MarkdownPreview } from './MarkdownPreview'
import { ParameterTable, type ParameterTableHandle, type ToolParam } from './ParameterTable'

interface Tool {
	id: string
	name: string
	schoolId: string | null
	schoolName: string | null
	schoolIds: string[]
	headline?: string | null
	concept?: string | null
	howItWorks?: string | null
	whenToUse?: string[] | null
	useCases?: string[] | null
	examplePrompts?: string[] | null
	notSuitableWhen?: string | null
	prompt?: string | null
	intensity?: string | null
	sessionPhase?: string | null
	mcpDescription?: string | null
	enabled: number
	categoryIds: string[]
	parameters: ToolParam[]
}

interface LookupItem { id: string; name: string }

interface ToolEditorProps {
	toolId: string
	initialTool?: Tool
}

const INTENSITIES = ['low', 'medium', 'high']
const PHASES = ['opening', 'exploration', 'intervention', 'consolidation']

function slugify(name: string) {
	return name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
}

interface AddItemDialogProps {
	open: boolean
	onClose: () => void
	title: string
	available: LookupItem[]
	onSelect: (id: string) => void
	onCreate: (id: string, name: string) => Promise<void>
}

function AddItemDialog({ open, onClose, title, available, onSelect, onCreate }: AddItemDialogProps) {
	const [query, setQuery] = useState('')
	const [creating, setCreating] = useState(false)

	const filtered = available.filter((item) =>
		item.name.toLowerCase().includes(query.toLowerCase())
	)
	const exactMatch = available.some(
		(item) => item.name.toLowerCase() === query.trim().toLowerCase()
	)
	const showCreate = query.trim().length > 0 && !exactMatch

	const handleCreate = async () => {
		const name = query.trim()
		if (!name) return
		setCreating(true)
		await onCreate(slugify(name), name)
		setCreating(false)
		setQuery('')
		onClose()
	}

	const handleSelect = (id: string) => {
		onSelect(id)
		setQuery('')
		onClose()
	}

	return (
		<Dialog open={open} onOpenChange={(v) => { if (!v) { setQuery(''); onClose() } }}>
			<DialogContent className='max-w-sm'>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
				</DialogHeader>
				<Input
					autoFocus
					placeholder='Search…'
					value={query}
					onChange={(e) => setQuery(e.target.value)}
				/>
				<div className='max-h-60 overflow-y-auto border rounded-md divide-y'>
					{filtered.length === 0 && !showCreate && (
						<p className='text-sm text-muted-foreground px-3 py-2'>No options available</p>
					)}
					{filtered.map((item) => (
						<button
							key={item.id}
							onClick={() => handleSelect(item.id)}
							className='w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors'
						>
							{item.name}
						</button>
					))}
					{showCreate && (
						<button
							onClick={handleCreate}
							disabled={creating}
							className='w-full text-left px-3 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors flex items-center gap-2'
						>
							<Plus className='h-3.5 w-3.5 shrink-0' />
							{creating ? 'Creating…' : `Create "${query.trim()}"`}
						</button>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}

export function ToolEditor({ toolId, initialTool }: ToolEditorProps) {
	const [tool, setTool] = useState<Tool | null>(
		initialTool ? { ...initialTool, schoolIds: initialTool.schoolIds ?? [] } : null
	)
	const [schools, setSchools] = useState<LookupItem[]>([])
	const [categories, setCategories] = useState<LookupItem[]>([])
	const [isLoading, setIsLoading] = useState(!initialTool)
	const [error, setError] = useState('')
	const [showPreview, setShowPreview] = useState(false)

	const [catDialogOpen, setCatDialogOpen] = useState(false)
	const [schoolDialogOpen, setSchoolDialogOpen] = useState(false)

	const paramTableRef = useRef<ParameterTableHandle>(null)

	useEffect(() => {
		const loadRefs = async () => {
			const [s, c] = await Promise.all([
				actions.schools.list(),
				actions.categories.list(),
			])
			if (!s.error) setSchools((s.data as { schools: LookupItem[] }).schools ?? [])
			if (!c.error) setCategories((c.data as { categories: LookupItem[] }).categories ?? [])
		}
		loadRefs()

		if (initialTool) return
		const loadTool = async () => {
			const { data, error: err } = await actions.tools.get({ id: toolId })
			if (err) { setError('Failed to load tool'); setIsLoading(false); return }
			const d = data as Tool
			setTool({ ...d, schoolIds: d.schoolIds ?? [] })
			setIsLoading(false)
		}
		loadTool()
	}, [toolId])

	const patchMeta = async (override?: Partial<Tool>) => {
		const t = override ? { ...tool!, ...override } : tool
		if (!t) return
		const { error: err } = await actions.tools.updateMeta({
			id: toolId,
			name: t.name,
			schoolIds: t.schoolIds,
			categoryIds: t.categoryIds,
			headline: t.headline ?? undefined,
			intensity: t.intensity,
			sessionPhase: t.sessionPhase,
			mcpDescription: t.mcpDescription,
			enabled: t.enabled === 1,
		})
		if (err) toast.error('Failed to save')
		else toast.success('Saved')
	}

	const patchGuide = async () => {
		if (!tool) return
		const { error: err } = await actions.tools.updatePrompt({ id: toolId, prompt: tool.prompt ?? null })
		if (err) toast.error('Failed to save')
		else toast.success('Saved')
	}

	const handleToggleEnabled = async (v: boolean) => {
		if (!tool) return
		setTool((t) => t ? { ...t, enabled: v ? 1 : 0 } : null)
		await actions.tools.toggle({ id: toolId, enabled: v })
	}

	const addCategory = async (catId: string) => {
		if (!tool || tool.categoryIds.includes(catId)) return
		const next = [...tool.categoryIds, catId]
		setTool((t) => t ? { ...t, categoryIds: next } : null)
		await actions.tools.updateMeta({ id: toolId, categoryIds: next })
	}

	const createAndAddCategory = async (id: string, name: string) => {
		const { error: err } = await actions.categories.create({ id, name })
		if (!err) {
			setCategories((prev) => [...prev, { id, name }])
			await addCategory(id)
		}
	}

	const removeCategory = async (catId: string) => {
		if (!tool) return
		const next = tool.categoryIds.filter((c) => c !== catId)
		setTool((t) => t ? { ...t, categoryIds: next } : null)
		await actions.tools.updateMeta({ id: toolId, categoryIds: next })
	}

	const addSchool = async (schoolId: string) => {
		if (!tool || tool.schoolIds.includes(schoolId)) return
		const next = [...tool.schoolIds, schoolId]
		setTool((t) => t ? { ...t, schoolIds: next } : null)
		await actions.tools.updateMeta({ id: toolId, schoolIds: next })
	}

	const createAndAddSchool = async (id: string, name: string) => {
		const { error: err } = await actions.schools.create({ id, name })
		if (!err) {
			setSchools((prev) => [...prev, { id, name }])
			await addSchool(id)
		}
	}

	const removeSchool = async (sid: string) => {
		if (!tool) return
		const next = tool.schoolIds.filter((s) => s !== sid)
		setTool((t) => t ? { ...t, schoolIds: next } : null)
		await actions.tools.updateMeta({ id: toolId, schoolIds: next })
	}

	type AssignedItem = { id: string; name: string }

	const catColumns = useMemo<ColumnDef<AssignedItem>[]>(() => [
		{
			accessorKey: 'name',
			header: 'Name',
			cell: ({ row }) => <span className='font-medium'>{row.original.name}</span>,
		},
		{
			id: 'actions',
			header: '',
			cell: ({ row }) => (
				<TooltipProvider>
					<Tooltip>
						<TooltipTrigger>
							<Button
								variant='ghost'
								size='icon'
								className='size-7 text-muted-foreground hover:text-destructive'
								onClick={() => removeCategory(row.original.id)}
							>
								<Trash2 className='h-3.5 w-3.5' />
							</Button>
						</TooltipTrigger>
						<TooltipContent>Remove category</TooltipContent>
					</Tooltip>
				</TooltipProvider>
			),
		},
	], [removeCategory])

	const schoolColumns = useMemo<ColumnDef<AssignedItem>[]>(() => [
		{
			accessorKey: 'name',
			header: 'Name',
			cell: ({ row }) => <span className='font-medium'>{row.original.name}</span>,
		},
		{
			id: 'actions',
			header: '',
			cell: ({ row }) => (
				<TooltipProvider>
					<Tooltip>
						<TooltipTrigger>
							<Button
								variant='ghost'
								size='icon'
								className='size-7 text-muted-foreground hover:text-destructive'
								onClick={() => removeSchool(row.original.id)}
							>
								<Trash2 className='h-3.5 w-3.5' />
							</Button>
						</TooltipTrigger>
						<TooltipContent>Remove school</TooltipContent>
					</Tooltip>
				</TooltipProvider>
			),
		},
	], [removeSchool])

	if (isLoading) return <div className='text-muted-foreground p-8'>Loading…</div>
	if (error || !tool) return <div className='text-red-600 p-8'>{error || 'Tool not found'}</div>

	const availableCats = categories.filter((c) => !tool.categoryIds.includes(c.id))
	const availableSchools = schools.filter((s) => !tool.schoolIds.includes(s.id))

	return (
		<div>
			<AddItemDialog
				open={catDialogOpen}
				onClose={() => setCatDialogOpen(false)}
				title='Add Category'
				available={availableCats}
				onSelect={addCategory}
				onCreate={createAndAddCategory}
			/>
			<AddItemDialog
				open={schoolDialogOpen}
				onClose={() => setSchoolDialogOpen(false)}
				title='Add School'
				available={availableSchools}
				onSelect={addSchool}
				onCreate={createAndAddSchool}
			/>

			{/* Sticky header */}
			<div className='sticky top-0 z-10 bg-background border-b -mx-6 px-6 mb-6'>
				<div className='flex items-center justify-between py-3'>
					<div className='flex items-center gap-3'>
						<h1 className='text-lg font-bold'>{tool.name}</h1>
						<Badge>{tool.id}</Badge>
					</div>
					<div className='flex items-center gap-2'>
						<Label className='normal-case text-sm font-normal tracking-normal text-muted-foreground'>Enabled</Label>
						<Switch checked={tool.enabled === 1} onCheckedChange={handleToggleEnabled} />
					</div>
				</div>
				<InPageNav />
			</div>

			<div className='space-y-8'>
				{/* Guide */}
				<section>
					<SectionHeader
						id='section-guide'
						navLabel='Guide'
						heading='Guide Template'
						actions={
							<div className='flex items-center gap-2'>
								<Label className='normal-case text-xs font-normal tracking-normal text-muted-foreground'>Preview</Label>
								<Switch checked={showPreview} onCheckedChange={setShowPreview} />
							</div>
						}
					>
						<div className='space-y-3'>
							{showPreview ? (
								<MarkdownPreview template={tool.prompt ?? ''} parameters={tool.parameters} />
							) : (
								<Textarea
									className='font-mono text-xs h-[600px]'
									value={tool.prompt ?? ''}
									onChange={(e) => setTool((t) => t ? { ...t, prompt: e.target.value } : null)}
									onBlur={patchGuide}
									placeholder={'Use {{variableName}} for substitution\n{{#if variableName}}...{{/if}} for conditionals'}
								/>
							)}
							<p className='text-xs text-muted-foreground'>
								Syntax: <code className='bg-muted px-1'>{'{{varName}}'}</code> substitution ·{' '}
								<code className='bg-muted px-1'>{'{{#if varName}}...{{/if}}'}</code> conditional
							</p>
						</div>
					</SectionHeader>
				</section>

				{/* Settings */}
				<section>
					<SectionHeader id='section-settings' navLabel='Settings' heading='Settings'>
						<div className='space-y-4'>
							<div className='grid grid-cols-2 gap-4'>
								<div className='space-y-2 col-span-2'>
									<Label htmlFor='tool-name'>Name</Label>
									<Input
										id='tool-name'
										value={tool.name}
										onChange={(e) => setTool((t) => t ? { ...t, name: e.target.value } : null)}
										onBlur={() => patchMeta()}
									/>
								</div>
								<div className='space-y-2'>
									<Label>Intensity</Label>
									<ToggleGroup
										value={tool.intensity ? [tool.intensity] : []}
										onValueChange={(v: string[]) => {
											const next = v.find((x) => x !== tool.intensity) ?? null
											setTool((t) => t ? { ...t, intensity: next } : null)
											patchMeta({ intensity: next })
										}}
									>
										{INTENSITIES.map((i) => (
											<ToggleGroupItem key={i} value={i} className='capitalize'>
												{i}
											</ToggleGroupItem>
										))}
									</ToggleGroup>
								</div>
								<div className='space-y-2'>
									<Label>Session Phase</Label>
									<ToggleGroup
										value={tool.sessionPhase ? [tool.sessionPhase] : []}
										onValueChange={(v: string[]) => {
											const next = v.find((x) => x !== tool.sessionPhase) ?? null
											setTool((t) => t ? { ...t, sessionPhase: next } : null)
											patchMeta({ sessionPhase: next })
										}}
									>
										{PHASES.map((p) => (
											<ToggleGroupItem key={p} value={p} className='capitalize'>
												{p}
											</ToggleGroupItem>
										))}
									</ToggleGroup>
								</div>
								<div className='space-y-2 col-span-2'>
									<Label htmlFor='tool-desc'>MCP Description</Label>
									<Textarea
										id='tool-desc'
										rows={3}
										value={tool.mcpDescription ?? ''}
										onChange={(e) =>
											setTool((t) => t ? { ...t, mcpDescription: e.target.value || null } : null)
										}
										onBlur={() => patchMeta()}
									/>
								</div>
							</div>
						</div>
					</SectionHeader>
				</section>

				{/* Parameters */}
				<section>
					<SectionHeader
						id='section-parameters'
						navLabel='Parameters'
						heading='Parameters'
						actions={
							<Button size='sm' onClick={() => paramTableRef.current?.startAdding()}>
								<Plus className='h-4 w-4' />
								Add Parameter
							</Button>
						}
					>
						<ParameterTable
							ref={paramTableRef}
							toolId={toolId}
							params={tool.parameters}
							onChange={(params) => setTool((t) => t ? { ...t, parameters: params } : null)}
						/>
					</SectionHeader>
				</section>

				{/* Categories */}
				<section>
					<SectionHeader
						id='section-categories'
						navLabel='Categories'
						heading='Categories'
						actions={
							<Button size='sm' onClick={() => setCatDialogOpen(true)}>
								<Plus className='h-4 w-4' />
								Add Category
							</Button>
						}
					>
						<DataTable
							columns={catColumns}
							data={tool.categoryIds.map((cid) => ({
								id: cid,
								name: categories.find((c) => c.id === cid)?.name ?? cid,
							}))}
							emptyMessage='No categories assigned.'
							getRowId={(row) => row.id}
						/>
					</SectionHeader>
				</section>

				{/* Schools */}
				<section>
					<SectionHeader
						id='section-schools'
						navLabel='Schools'
						heading='Schools'
						actions={
							<Button size='sm' onClick={() => setSchoolDialogOpen(true)}>
								<Plus className='h-4 w-4' />
								Add School
							</Button>
						}
					>
						<DataTable
							columns={schoolColumns}
							data={tool.schoolIds.map((sid) => ({
								id: sid,
								name: schools.find((s) => s.id === sid)?.name ?? sid,
							}))}
							emptyMessage='No schools assigned.'
							getRowId={(row) => row.id}
						/>
					</SectionHeader>
				</section>
			</div>
		</div>
	)
}
