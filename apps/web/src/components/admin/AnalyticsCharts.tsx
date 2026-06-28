import { useEffect, useState } from 'react'
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface DailyData {
  date: string
  sessions: number
}

interface ToolData {
  tool_id: string
  count: number
}

interface SchoolData {
  school: string
  count: number
}

const COLORS = ['#0f172a', '#1e293b', '#475569', '#64748b', '#94a3b8', '#cbd5e1']

export function AnalyticsCharts() {
  const [dailyData, setDailyData] = useState<DailyData[]>([])
  const [toolData, setToolData] = useState<ToolData[]>([])
  const [schoolData, setSchoolData] = useState<SchoolData[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const [daily, invocations, schools] = await Promise.all([
          fetch('/api/admin/analytics/daily?days=30').then((r) => r.json()),
          fetch('/api/admin/analytics/invocations?days=30').then((r) => r.json()),
          fetch('/api/admin/analytics/schools').then((r) => r.json()),
        ])

        setDailyData(daily.daily || [])
        setToolData((invocations.invocations || []).slice(0, 10))
        setSchoolData(schools.schools || [])
      } catch (error) {
        console.error('Failed to fetch analytics:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchAnalytics()
  }, [])

  if (isLoading) {
    return <div className='text-center text-slate-500'>Loading charts...</div>
  }

  return (
    <div className='space-y-6'>
      <Card>
        <CardHeader>
          <CardTitle>Daily Active Sessions (30 days)</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width='100%' height={300}>
            <LineChart data={dailyData}>
              <CartesianGrid strokeDasharray='3 3' />
              <XAxis dataKey='date' />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type='monotone' dataKey='sessions' stroke='#0f172a' strokeWidth={2} name='Sessions' />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
        <Card>
          <CardHeader>
            <CardTitle>Top Tools Used</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width='100%' height={300}>
              <BarChart data={toolData}>
                <CartesianGrid strokeDasharray='3 3' />
                <XAxis dataKey='tool_id' />
                <YAxis />
                <Tooltip />
                <Bar dataKey='count' fill='#0f172a' name='Invocations' />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tools by Therapy School</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width='100%' height={300}>
              <PieChart>
                <Pie
                  data={schoolData}
                  cx='50%'
                  cy='50%'
                  labelLine={false}
                  label={({ school, percent }) => `${school} ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill='#0f172a'
                  dataKey='count'
                >
                  {schoolData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
