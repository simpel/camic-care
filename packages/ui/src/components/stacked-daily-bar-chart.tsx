"use client";

import { Bar, BarChart, XAxis } from "recharts";
import {
	ChartContainer,
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@repo/ui/shadcn/components/ui/chart";

export type StackedDailyBarPoint = { date: string; mcp: number; app: number };

function formatDate(value: string) {
	return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const chartConfig = {
	app: {
		label: "In-app",
		color: "var(--chart-1)",
	},
	mcp: {
		label: "MCP",
		color: "var(--chart-2)",
	},
} satisfies ChartConfig;

/** Daily count bar chart split into an in-app vs MCP stacked series — same
 * zero-filled-day shape as `DailyBarChart`, but one series per source so the
 * two surfaces' contribution to a metric is visible per day. */
export function StackedDailyBarChart({ data }: { data: StackedDailyBarPoint[] }) {
	return (
		<ChartContainer config={chartConfig} className="aspect-auto h-40 w-full border-none">
			<BarChart data={data} margin={{ top: 8, bottom: 0, left: 0, right: 0 }}>
				<XAxis
					dataKey="date"
					tickFormatter={formatDate}
					tickLine={false}
					axisLine={false}
					minTickGap={32}
					fontSize={11}
				/>
				<ChartTooltip
					content={
						<ChartTooltipContent labelFormatter={(value) => formatDate(String(value))} />
					}
				/>
				<ChartLegend content={<ChartLegendContent />} />
				<Bar
					dataKey="app"
					stackId="usage"
					fill="var(--color-app)"
					radius={[0, 0, 4, 4]}
					isAnimationActive={false}
				/>
				<Bar
					dataKey="mcp"
					stackId="usage"
					fill="var(--color-mcp)"
					radius={[4, 4, 0, 0]}
					isAnimationActive={false}
				/>
			</BarChart>
		</ChartContainer>
	);
}
