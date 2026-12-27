import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "./chart";

const meta = {
	title: "shadcn/Chart",
	component: ChartContainer,
	tags: ["autodocs"],
} satisfies Meta<typeof ChartContainer>;

export default meta;
// Untyped StoryObj: every story here supplies its own `render` and no args,
// so there are no required `component` props to satisfy.
type Story = StoryObj;

const data = [
	{ day: "Mon", calls: 4 },
	{ day: "Tue", calls: 7 },
	{ day: "Wed", calls: 2 },
	{ day: "Thu", calls: 9 },
	{ day: "Fri", calls: 5 },
];

const config = {
	calls: { label: "Tool calls", color: "var(--chart-1)" },
} satisfies ChartConfig;

export const BarChartExample: Story = {
	render: () => (
		<ChartContainer config={config} className="h-64 w-96">
			<BarChart data={data}>
				<CartesianGrid vertical={false} />
				<XAxis dataKey="day" tickLine={false} axisLine={false} />
				<ChartTooltip content={<ChartTooltipContent />} />
				<Bar dataKey="calls" fill="var(--color-calls)" radius={4} />
			</BarChart>
		</ChartContainer>
	),
};
