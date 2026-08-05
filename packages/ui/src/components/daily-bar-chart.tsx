"use client";

import { Bar, BarChart, XAxis } from "recharts";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@repo/ui/shadcn/components/ui/chart";

export type DailyBarPoint = { date: string; count: number };

function formatDate(value: string) {
	return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const chartConfig = {
	count: {
		label: "Count",
		color: "var(--chart-1)",
	},
} satisfies ChartConfig;

/** Daily count bar chart — sessions, check-ins, messages, anything bucketed
 * by day over a stats-period window. Zero-filled days come in as `count: 0`
 * from the query so gaps render as flat bars, not missing data. */
export function DailyBarChart({ data }: { data: DailyBarPoint[] }) {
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
				<Bar dataKey="count" fill="var(--color-count)" radius={4} isAnimationActive={false} />
			</BarChart>
		</ChartContainer>
	);
}
