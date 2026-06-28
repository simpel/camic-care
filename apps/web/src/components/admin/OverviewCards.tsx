import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface OverviewData {
  totalSessions: number
  activeSessions: number
  totalInvocations: number
  topTools: Array<{ tool_id: string; count: number }>
}

export function OverviewCards() {
  const [data, setData] = useState<OverviewData | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch('/api/admin/analytics/overview')
        const result = await response.json()
        setData(result)
      } catch (error) {
        console.error('Failed to fetch overview data:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchData()
  }, [])

  if (isLoading) {
    return <div className='text-center text-slate-500'>Loading overview...</div>
  }

  if (!data) {
    return <div className='text-center text-slate-500'>Failed to load overview data</div>
  }

  return (
    <div className='grid grid-cols-1 md:grid-cols-4 gap-4 mb-6'>
      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
          <CardTitle className='text-sm font-medium'>Total Sessions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold'>{data.totalSessions}</div>
          <p className='text-xs text-slate-500 mt-1'>all time</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
          <CardTitle className='text-sm font-medium'>Active Sessions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold'>{data.activeSessions}</div>
          <p className='text-xs text-slate-500 mt-1'>last 30 days</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
          <CardTitle className='text-sm font-medium'>Total Invocations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold'>{data.totalInvocations}</div>
          <p className='text-xs text-slate-500 mt-1'>tools used</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
          <CardTitle className='text-sm font-medium'>Top Tool</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='text-2xl font-bold'>{data.topTools[0]?.tool_id || 'N/A'}</div>
          <p className='text-xs text-slate-500 mt-1'>{data.topTools[0]?.count || 0} uses</p>
        </CardContent>
      </Card>
    </div>
  )
}
