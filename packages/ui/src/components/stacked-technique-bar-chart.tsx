"use client";

import { Bar, BarChart, XAxis, YAxis } from "recharts";
import {
	ChartContainer,
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@repo/ui/shadcn/components/ui/chart";

export type TechniqueBarPoint = {
	id: string;
	name: string;
	slug: string;
	area: string;
	mcpCount: number;
	appCount: number;
};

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

/** Horizontal stacked bar chart ranking techniques by uses, split into
 * in-app vs MCP series — the chart counterpart of `StackedDailyBarChart`,
 * laid out sideways since technique names don't fit a category x-axis. */
export function StackedTechniqueBarChart({ data }: { data: TechniqueBarPoint[] }) {
	const chartData = data.map((d) => ({ name: d.name, app: d.appCount, mcp: d.mcpCount }));
	const height = Math.max(chartData.length * 32, 96);

	return (
		<ChartContainer config={chartConfig} className="aspect-auto w-full border-none" style={{ height }}>
			<BarChart
				data={chartData}
				layout="vertical"
				margin={{ top: 8, bottom: 0, left: 0, right: 16 }}
			>
				<XAxis type="number" tickLine={false} axisLine={false} fontSize={11} allowDecimals={false} />
				<YAxis
					type="category"
					dataKey="name"
					tickLine={false}
					axisLine={false}
					width={160}
					fontSize={11}
				/>
				<ChartTooltip content={<ChartTooltipContent />} />
				<ChartLegend content={<ChartLegendContent />} />
				<Bar dataKey="app" stackId="usage" fill="var(--color-app)" radius={[4, 0, 0, 4]} isAnimationActive={false} />
				<Bar dataKey="mcp" stackId="usage" fill="var(--color-mcp)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
			</BarChart>
		</ChartContainer>
	);
}
