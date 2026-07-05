export interface OverviewData {
  totalSessions: number
  activeSessions: number
  totalInvocations: number
  topTools: Array<{ tool_id: string; count: number }>
}

interface Props {
  data: OverviewData
}

export function OverviewCards({ data }: Props) {
  if (!data) {
    return <div className='text-center text-muted-foreground'>Failed to load overview data</div>
  }

  return (
    <div className='grid grid-cols-1 md:grid-cols-4 gap-4 mb-6'>
      <div className='bg-card rounded-lg p-4 border'>
        <p className='text-sm font-medium text-muted-foreground'>Total Sessions</p>
        <div className='text-2xl font-bold mt-1'>{data.totalSessions}</div>
        <p className='text-xs text-muted-foreground mt-1'>all time</p>
      </div>

      <div className='bg-card rounded-lg p-4 border'>
        <p className='text-sm font-medium text-muted-foreground'>Active Sessions</p>
        <div className='text-2xl font-bold mt-1'>{data.activeSessions}</div>
        <p className='text-xs text-muted-foreground mt-1'>last 30 days</p>
      </div>

      <div className='bg-card rounded-lg p-4 border'>
        <p className='text-sm font-medium text-muted-foreground'>Total Invocations</p>
        <div className='text-2xl font-bold mt-1'>{data.totalInvocations}</div>
        <p className='text-xs text-muted-foreground mt-1'>tools used</p>
      </div>

      <div className='bg-card rounded-lg p-4 border'>
        <p className='text-sm font-medium text-muted-foreground'>Top Tool</p>
        <div className='text-2xl font-bold mt-1'>{data.topTools[0]?.tool_id || 'N/A'}</div>
        <p className='text-xs text-muted-foreground mt-1'>{data.topTools[0]?.count || 0} uses</p>
      </div>
    </div>
  )
}
