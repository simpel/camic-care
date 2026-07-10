"use client";

import { Line, LineChart } from "recharts";
import type { DotProps } from "recharts";
import { ChartContainer, type ChartConfig } from "@repo/ui/shadcn/components/ui/chart";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";

const chartConfig = {
	calls: {
		label: "Tool calls",
		color: "var(--primary)",
	},
} satisfies ChartConfig;

type TechniqueCount = { name: string; count: number };
type UsagePoint = { date: string; calls: number; techniques: TechniqueCount[] };

function formatDate(value: string) {
	return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function joinTechniques(techniques: TechniqueCount[]): (string | TechniqueCount)[] {
	if (techniques.length === 1) return [techniques[0]!];
	if (techniques.length === 2) return [techniques[0]!, " and ", techniques[1]!];
	const parts: (string | TechniqueCount)[] = [];
	techniques.slice(0, -1).forEach((t, i) => {
		parts.push(t);
		parts.push(i === techniques.length - 2 ? " and " : ", ");
	});
	parts.push(techniques[techniques.length - 1]!);
	return parts;
}

function UsageSentence({ techniques }: { techniques: TechniqueCount[] }) {
	const calls = techniques.reduce((sum, t) => sum + t.count, 0);
	return (
		<span className="text-sm font-normal text-foreground">
			You used{" "}
			{joinTechniques(techniques).map((part, i) =>
				typeof part === "string" ? (
					<span key={i}>{part}</span>
				) : (
					<span key={i} className="font-semibold">
						{part.name}
					</span>
				)
			)}{" "}
			{calls} time{calls === 1 ? "" : "s"} today.
		</span>
	);
}

function UsageDot(props: DotProps & { payload?: UsagePoint }) {
	const { cx, cy, payload } = props;
	if (cx == null || cy == null || !payload) return null;

	return (
		<HoverCard>
			<HoverCardTrigger
				delay={0}
				render={
					<circle
						cx={cx}
						cy={cy}
						r={10}
						fill="transparent"
						stroke="none"
						className="cursor-pointer"
					/>
				}
			/>
			<circle
				cx={cx}
				cy={cy}
				r={4}
				fill="var(--color-calls)"
				stroke="var(--background)"
				strokeWidth={1.5}
				className="pointer-events-none"
			/>
			<HoverCardContent className="w-auto">
				<div className="flex flex-col gap-1">
					<span className="text-xs text-muted-foreground">{formatDate(payload.date)}</span>
					{payload.techniques.length === 0 ? (
						<span className="text-sm text-muted-foreground">No sessions</span>
					) : (
						<UsageSentence techniques={payload.techniques} />
					)}
				</div>
			</HoverCardContent>
		</HoverCard>
	);
}

export function UsageChart({ data }: { data: UsagePoint[] }) {
	return (
		<ChartContainer config={chartConfig} className="aspect-auto h-56 w-full border-none">
			<LineChart data={data} margin={{ top: 8, bottom: 8, left: 8, right: 8 }}>
				<Line
					dataKey="calls"
					type="monotone"
					stroke="var(--color-calls)"
					strokeWidth={2}
					dot={<UsageDot />}
					activeDot={false}
					isAnimationActive={false}
				/>
			</LineChart>
		</ChartContainer>
	);
}
