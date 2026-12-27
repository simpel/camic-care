"use client";

import { ComposedChart, Bar, Line, CartesianGrid, XAxis, YAxis } from "recharts";
import { DailyCreditBalance } from "@repo/db/queries";
import {
	ChartConfig,
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@repo/ui/shadcn/components/ui/chart";

const chartConfig = {
	balance: {
		label: "Credits",
		color: "var(--primary)",
	},
} satisfies ChartConfig;

interface CreditChartProps {
	data: DailyCreditBalance[];
}

export function CreditChart({ data }: CreditChartProps) {
	if (!data || data.length === 0) {
		return null;
	}

	return (
		<div className="flex flex-col gap-4 w-full">
			<ChartContainer config={chartConfig} className="h-[250px] w-full">
				<ComposedChart data={data} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
					<CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
					<XAxis
						dataKey="date"
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						tickFormatter={(value) => {
							const date = new Date(value);
							return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
						}}
						className="text-xs text-muted-foreground"
					/>
					<YAxis
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						className="text-xs text-muted-foreground"
					/>
					<ChartTooltip
						cursor={false}
						content={<ChartTooltipContent indicator="line" />}
					/>
					<Bar
						dataKey="balance"
						fill="var(--color-balance)"
						radius={[4, 4, 0, 0]}
						fillOpacity={0.8}
					/>
					<Line
						type="monotone"
						dataKey="balance"
						stroke="var(--color-balance)"
						strokeWidth={2}
						dot={false}
						activeDot={{ r: 4 }}
					/>
				</ComposedChart>
			</ChartContainer>
		</div>
	);
}
