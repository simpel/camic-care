import type { Meta, StoryObj } from "@storybook/react-vite";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

const meta = {
	title: "shadcn/Table",
	component: Table,
	tags: ["autodocs"],
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

const CHECKINS = [
	{ date: "Jul 28", rating: 7, note: "Good day overall" },
	{ date: "Jul 27", rating: 5, note: "A bit tired" },
	{ date: "Jul 26", rating: 8, note: "" },
];

export const Default: Story = {
	render: () => (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Date</TableHead>
					<TableHead>Rating</TableHead>
					<TableHead>Note</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{CHECKINS.map((c) => (
					<TableRow key={c.date}>
						<TableCell>{c.date}</TableCell>
						<TableCell>{c.rating}/10</TableCell>
						<TableCell className="text-muted-foreground">{c.note || "—"}</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	),
};
