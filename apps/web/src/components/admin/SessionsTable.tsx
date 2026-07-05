import { useMemo } from 'react'
import { type ColumnDef } from '@tanstack/react-table'
import { DataTable, SectionHeader } from '@/components/ui/data-table'

interface Session {
  id: string
  createdAt: string
  expiresAt: string
  toolCount: number
}

interface Props {
  initialSessions: Session[]
}

function SessionsTable({ initialSessions }: Props) {
  const columns = useMemo<ColumnDef<Session>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'Session ID',
        cell: (info) => <span className='font-mono text-sm'>{(info.getValue() as string).slice(0, 12)}...</span>,
      },
      {
        accessorKey: 'createdAt',
        header: 'Created',
        cell: (info) => new Date(info.getValue() as string).toLocaleDateString(),
      },
      {
        accessorKey: 'expiresAt',
        header: 'Expires',
        cell: (info) => new Date(info.getValue() as string).toLocaleDateString(),
      },
      {
        accessorKey: 'toolCount',
        header: 'Tools Used',
        cell: (info) => info.getValue(),
      },
    ],
    []
  )

  return <DataTable columns={columns} data={initialSessions} />
}

export function SessionsSection({ initialSessions }: Props) {
  return (
    <SectionHeader heading="Sessions" description="All user sessions.">
      <SessionsTable initialSessions={initialSessions} />
    </SectionHeader>
  )
}
