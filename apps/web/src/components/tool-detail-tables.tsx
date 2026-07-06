import { DataTable } from '@/components/ui/data-table'
import type { ColumnDef } from '@tanstack/react-table'

type InfoRow = { property: string; value: string }
type ParamRow = { id: number; label: string; required: string; description: string }

const infoColumns: ColumnDef<InfoRow>[] = [
	{ accessorKey: 'property', header: 'Property' },
	{ accessorKey: 'value', header: 'Value' },
]

const paramColumns: ColumnDef<ParamRow>[] = [
	{ accessorKey: 'label', header: 'What to share' },
	{ accessorKey: 'required', header: 'Required', size: 100 },
	{ accessorKey: 'description', header: 'What it means' },
]

const INTERNAL_PARAM = /^(sessionId|session_id|userId|user_id|sessionUser|session_user)/i

interface ToolParameter {
	id: number
	name: string
	label: string
	description: string | null
	required: number
}

interface Props {
	intensity?: string | null
	sessionPhase?: string | null
	parameters: ToolParameter[]
}

export function ToolDetailTables({ intensity, sessionPhase, parameters }: Props) {
	const infoRows: InfoRow[] = []
	if (intensity) infoRows.push({ property: 'Intensity', value: capitalize(intensity) })
	if (sessionPhase) infoRows.push({ property: 'Session phase', value: capitalize(sessionPhase) })

	const paramRows: ParamRow[] = parameters
		.filter((p) => !INTERNAL_PARAM.test(p.name))
		.map((p) => ({
			id: p.id,
			label: p.label,
			required: p.required === 1 ? 'Yes' : 'No',
			description: p.description ?? '',
		}))

	return (
		<>
			{infoRows.length > 0 && (
				<div className='mt-10'>
					<h2 className='text-lg font-semibold text-foreground mb-3'>Session details</h2>
					<DataTable columns={infoColumns} data={infoRows} pageSize={50} />
				</div>
			)}
			{paramRows.length > 0 && (
				<div className='mt-10'>
					<h2 className='text-lg font-semibold text-foreground mb-3'>What you'll need to share</h2>
					<DataTable columns={paramColumns} data={paramRows} pageSize={50} />
				</div>
			)}
		</>
	)
}

function capitalize(s: string) {
	return s.charAt(0).toUpperCase() + s.slice(1)
}
