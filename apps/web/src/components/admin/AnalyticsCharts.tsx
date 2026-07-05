import { useEffect, useMemo, useState } from 'react'
import { actions } from 'astro:actions'
import { LineChart, Line, BarChart, Bar, PieChart, Pie, XAxis, YAxis, CartesianGrid } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from '@/components/ui/chart'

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

const PALETTE = ['#0f172a', '#1e293b', '#475569', '#64748b', '#94a3b8', '#cbd5e1']

const sessionsConfig: ChartConfig = {
  sessions: { label: 'Sessions', color: '#0f172a' },
}

const toolsConfig: ChartConfig = {
  count: { label: 'Invocations', color: '#0f172a' },
}

interface ChartData {
  daily: DailyData[]
  invocations: ToolData[]
  schools: SchoolData[]
}

interface AnalyticsChartsProps {
  initialData?: ChartData
}

export function AnalyticsCharts({ initialData }: AnalyticsChartsProps) {
  const [dailyData, setDailyData] = useState<DailyData[]>(initialData?.daily ?? [])
  const [toolData, setToolData] = useState<ToolData[]>(initialData?.invocations ?? [])
  const [schoolData, setSchoolData] = useState<SchoolData[]>(initialData?.schools ?? [])
  const [isLoading, setIsLoading] = useState(!initialData)

  useEffect(() => {
    if (initialData) return
    const load = async () => {
      const { data, error } = await actions.analytics.charts()
      if (error) { console.error('Failed to fetch analytics:', error); setIsLoading(false); return }
      if (data) {
        setDailyData(data.daily)
        setToolData(data.invocations)
        setSchoolData(data.schools)
      }
      setIsLoading(false)
    }
    load()
  }, [])

  const schoolChartConfig = useMemo<ChartConfig>(() => {
    const config: ChartConfig = {}
    schoolData.forEach((d, i) => {
      config[`school${i}`] = { label: d.school, color: PALETTE[i % PALETTE.length] }
    })
    return config
  }, [schoolData])

  const schoolChartData = useMemo(
    () => schoolData.map((d, i) => ({ ...d, fill: `var(--color-school${i})` })),
    [schoolData],
  )

  if (isLoading) {
    return <div className='text-center text-muted-foreground'>Loading charts...</div>
  }

  return (
    <div className='space-y-6'>
      <div className='bg-card rounded-lg p-4 border'>
        <h2 className='text-sm font-semibold mb-4'>Daily Active Sessions (30 days)</h2>
        <ChartContainer config={sessionsConfig} className='h-[300px] w-full'>
          <LineChart data={dailyData}>
            <CartesianGrid strokeDasharray='3 3' />
            <XAxis dataKey='date' />
            <YAxis />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line
              type='monotone'
              dataKey='sessions'
              stroke='var(--color-sessions)'
              strokeWidth={2}
            />
          </LineChart>
        </ChartContainer>
      </div>

      <div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
        <div className='bg-card rounded-lg p-4 border'>
          <h2 className='text-sm font-semibold mb-4'>Top Tools Used</h2>
          <ChartContainer config={toolsConfig} className='h-[300px] w-full'>
            <BarChart data={toolData}>
              <CartesianGrid strokeDasharray='3 3' />
              <XAxis dataKey='tool_id' />
              <YAxis />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey='count' fill='var(--color-count)' />
            </BarChart>
          </ChartContainer>
        </div>

        <div className='bg-card rounded-lg p-4 border'>
          <h2 className='text-sm font-semibold mb-4'>Tools by Therapy School</h2>
          <ChartContainer config={schoolChartConfig} className='h-[300px] w-full'>
            <PieChart>
              <Pie
                data={schoolChartData}
                cx='50%'
                cy='50%'
                labelLine={false}
                label={(props: { school?: string; percent?: number }) =>
                  `${props.school ?? ''} ${((props.percent ?? 0) * 100).toFixed(0)}%`
                }
                outerRadius={80}
                dataKey='count'
              />
              <ChartTooltip content={<ChartTooltipContent nameKey='school' />} />
            </PieChart>
          </ChartContainer>
        </div>
      </div>
    </div>
  )
}
