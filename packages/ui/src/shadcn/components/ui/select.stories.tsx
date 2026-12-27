import type { Meta, StoryObj } from "@storybook/react-vite";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const meta = {
	title: "shadcn/Select",
	component: Select,
	tags: ["autodocs"],
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<Select defaultValue="cbt" defaultOpen>
			<SelectTrigger className="w-48">
				<SelectValue placeholder="Select a school" />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="cbt">CBT</SelectItem>
				<SelectItem value="act">ACT</SelectItem>
				<SelectItem value="dbt">DBT</SelectItem>
			</SelectContent>
		</Select>
	),
};
